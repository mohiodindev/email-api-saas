/**
 * Billing Service
 *
 * Business logic for Stripe billing integration:
 *   - Customer creation / lookup
 *   - Subscription management (create, update, cancel)
 *   - Stripe webhook processing
 *   - Usage metering
 *   - Invoice history
 *
 * Stripe SDK is lazy-loaded — if STRIPE_SECRET_KEY is not set,
 * billing endpoints return 503 gracefully.
 */

const billingRepo = require('../repositories/billingRepository');
const logger = require('../utils/logger');
const { AppError } = require('../middleware/errorHandler');

let stripe = null;

const getStripe = () => {
  if (!stripe) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) {
      throw new AppError(
        'Billing is not configured. Set STRIPE_SECRET_KEY.',
        503,
        'BILLING_NOT_CONFIGURED',
      );
    }
    // eslint-disable-next-line global-require
    stripe = require('stripe')(key);
  }
  return stripe;
};

// ── Customer Management ──────────────────────────────────────

const getOrCreateCustomer = async (user) => {
  let customer = await billingRepo.findCustomerByUserId(user.id);
  if (customer) return customer;

  const stripeClient = getStripe();
  const stripeCustomer = await stripeClient.customers.create({
    email: user.email,
    name: user.name || undefined,
    metadata: { userId: user.id },
  });

  customer = await billingRepo.createCustomer({
    userId: user.id,
    stripeCustomerId: stripeCustomer.id,
    metadata: { email: user.email },
  });

  logger.info('Stripe customer created', {
    userId: user.id,
    stripeCustomerId: stripeCustomer.id,
  });

  return customer;
};

// ── Subscription Management ──────────────────────────────────

const createCheckoutSession = async (user, { priceId, successUrl, cancelUrl }) => {
  if (!priceId) throw new AppError('priceId is required.', 400, 'VALIDATION_ERROR');

  const stripeClient = getStripe();
  const customer = await getOrCreateCustomer(user);

  const session = await stripeClient.checkout.sessions.create({
    customer: customer.stripe_customer_id,
    mode: 'subscription',
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: successUrl || `${process.env.FRONTEND_URL || 'http://localhost:3000'}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: cancelUrl || `${process.env.FRONTEND_URL || 'http://localhost:3000'}/billing/cancel`,
    metadata: { userId: user.id },
  });

  logger.info('Checkout session created', {
    userId: user.id,
    sessionId: session.id,
    priceId,
  });

  return { sessionId: session.id, url: session.url };
};

const createPortalSession = async (user, { returnUrl }) => {
  const stripeClient = getStripe();
  const customer = await getOrCreateCustomer(user);

  const session = await stripeClient.billingPortal.sessions.create({
    customer: customer.stripe_customer_id,
    return_url: returnUrl || `${process.env.FRONTEND_URL || 'http://localhost:3000'}/billing`,
  });

  return { url: session.url };
};

const getSubscription = async (userId) => {
  const sub = await billingRepo.findActiveSubscription(userId);
  if (!sub) return null;
  return sub;
};

const listSubscriptions = async (userId) => {
  return billingRepo.listSubscriptions(userId);
};

const cancelSubscription = async (userId) => {
  const sub = await billingRepo.findActiveSubscription(userId);
  if (!sub) {
    throw new AppError('No active subscription found.', 404, 'NO_SUBSCRIPTION');
  }

  const stripeClient = getStripe();
  await stripeClient.subscriptions.update(sub.stripe_subscription_id, {
    cancel_at_period_end: true,
  });

  const updated = await billingRepo.updateSubscription(sub.stripe_subscription_id, {
    cancelAt: new Date(sub.current_period_end),
  });

  logger.info('Subscription set to cancel at period end', {
    userId,
    subscriptionId: sub.stripe_subscription_id,
  });

  return updated;
};

// ── Stripe Webhook Processing ────────────────────────────────

const handleStripeWebhook = async (rawBody, signature) => {
  const stripeClient = getStripe();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!webhookSecret) {
    throw new AppError('Stripe webhook secret not configured.', 503, 'WEBHOOK_NOT_CONFIGURED');
  }

  let event;
  try {
    event = stripeClient.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    throw new AppError(`Webhook signature verification failed: ${err.message}`, 400, 'INVALID_SIGNATURE');
  }

  logger.info('Stripe webhook received', { type: event.type, id: event.id });

  switch (event.type) {
    case 'checkout.session.completed':
      await handleCheckoutCompleted(event.data.object);
      break;

    case 'customer.subscription.created':
    case 'customer.subscription.updated':
      await handleSubscriptionUpdated(event.data.object);
      break;

    case 'customer.subscription.deleted':
      await handleSubscriptionDeleted(event.data.object);
      break;

    case 'invoice.paid':
    case 'invoice.payment_failed':
    case 'invoice.finalized':
      await handleInvoiceEvent(event.data.object);
      break;

    default:
      logger.debug('Unhandled Stripe event type', { type: event.type });
  }

  return { received: true, type: event.type };
};

const handleCheckoutCompleted = async (session) => {
  logger.info('Checkout session completed', {
    sessionId: session.id,
    customerId: session.customer,
    subscriptionId: session.subscription,
  });
};

const handleSubscriptionUpdated = async (sub) => {
  const customer = await billingRepo.findCustomerByStripeId(sub.customer);
  if (!customer) {
    logger.warn('Subscription update for unknown customer', { customerId: sub.customer });
    return;
  }

  const existing = await billingRepo.findSubscriptionByStripeId(sub.id);
  if (existing) {
    await billingRepo.updateSubscription(sub.id, {
      status: sub.status,
      stripePriceId: sub.items?.data?.[0]?.price?.id || existing.stripe_price_id,
      currentPeriodStart: sub.current_period_start ? new Date(sub.current_period_start * 1000) : null,
      currentPeriodEnd: sub.current_period_end ? new Date(sub.current_period_end * 1000) : null,
      cancelAt: sub.cancel_at ? new Date(sub.cancel_at * 1000) : null,
      canceledAt: sub.canceled_at ? new Date(sub.canceled_at * 1000) : null,
    });
  } else {
    await billingRepo.createSubscription({
      userId: customer.user_id,
      billingCustomerId: customer.id,
      stripeSubscriptionId: sub.id,
      stripePriceId: sub.items?.data?.[0]?.price?.id || 'unknown',
      planId: null,
      status: sub.status,
      currentPeriodStart: sub.current_period_start ? new Date(sub.current_period_start * 1000) : null,
      currentPeriodEnd: sub.current_period_end ? new Date(sub.current_period_end * 1000) : null,
    });
  }

  logger.info('Subscription synced', {
    stripeSubscriptionId: sub.id,
    status: sub.status,
    userId: customer.user_id,
  });
};

const handleSubscriptionDeleted = async (sub) => {
  await billingRepo.updateSubscription(sub.id, {
    status: 'canceled',
    canceledAt: new Date(),
  });
  logger.info('Subscription canceled', { stripeSubscriptionId: sub.id });
};

const handleInvoiceEvent = async (invoice) => {
  const customer = await billingRepo.findCustomerByStripeId(invoice.customer);
  if (!customer) {
    logger.warn('Invoice for unknown customer', { customerId: invoice.customer });
    return;
  }

  // Find local subscription if exists
  let subscriptionId = null;
  if (invoice.subscription) {
    const sub = await billingRepo.findSubscriptionByStripeId(invoice.subscription);
    subscriptionId = sub?.id || null;
  }

  await billingRepo.upsertInvoice({
    userId: customer.user_id,
    stripeInvoiceId: invoice.id,
    subscriptionId,
    amountDue: invoice.amount_due || 0,
    amountPaid: invoice.amount_paid || 0,
    currency: invoice.currency || 'usd',
    status: invoice.status || 'draft',
    hostedInvoiceUrl: invoice.hosted_invoice_url || null,
    pdfUrl: invoice.invoice_pdf || null,
    periodStart: invoice.period_start ? new Date(invoice.period_start * 1000) : null,
    periodEnd: invoice.period_end ? new Date(invoice.period_end * 1000) : null,
  });
};

// ── Usage Metering ───────────────────────────────────────────

const recordUsage = async (userId, field, amount = 1) => {
  return billingRepo.incrementUsage(userId, field, amount);
};

const getUsage = async (userId, opts = {}) => {
  return billingRepo.getUsage(userId, opts);
};

const getUsageSummary = async (userId, opts = {}) => {
  return billingRepo.getUsageSummary(userId, opts);
};

const getCurrentMonthUsage = async (userId) => {
  return billingRepo.getCurrentMonthUsage(userId);
};

// ── Invoices ─────────────────────────────────────────────────

const listInvoices = async (userId, opts = {}) => {
  return billingRepo.listInvoices(userId, opts);
};

module.exports = {
  getOrCreateCustomer,
  createCheckoutSession,
  createPortalSession,
  getSubscription,
  listSubscriptions,
  cancelSubscription,
  handleStripeWebhook,
  recordUsage,
  getUsage,
  getUsageSummary,
  getCurrentMonthUsage,
  listInvoices,
};

import * as yup from 'yup';

export const settingsSchema = yup.object().shape({
  platform_name: yup.string().required('Platform name is required'),
  support_email: yup.string().email('Must be a valid email address').required('Support email is required'),
  default_retry_attempts: yup.number().positive('Must be a positive number').required('Default retry attempts is required'),
  allow_registrations: yup.boolean(),
  require_verification: yup.boolean(),
  enable_smart_routing: yup.boolean(),
});

import * as yup from 'yup';

export const planSchema = yup.object().shape({
  name: yup.string().min(3, 'Plan name must be at least 3 characters').required('Plan name is required'),
  display_name: yup.string().min(3, 'Display name must be at least 3 characters').required('Display name is required'),
  monthly_email_limit: yup.number().positive('Monthly limit must be a positive number').required('Monthly email limit is required'),
  daily_email_limit: yup.number()
    .positive('Daily limit must be a positive number')
    .max(yup.ref('monthly_email_limit'), 'Daily limit cannot exceed monthly limit')
    .required('Daily email limit is required'),
  price: yup.number().positive('Price must be a positive number').required('Price is required'),
  domain_limit: yup.number().integer('Domain limit must be an integer').positive('Domain limit must be a positive integer').required('Domain limit is required'),
  api_key_limit: yup.number().integer('API Key limit must be an integer').positive('API Key limit must be a positive integer').required('API Key limit is required'),
});

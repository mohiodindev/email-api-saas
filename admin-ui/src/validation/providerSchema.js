import * as yup from 'yup';

export const providerSchema = yup.object().shape({
  name: yup.string().required('Provider name is required'),
  api_key: yup.string().min(8, 'API Key must be at least 8 characters').required('API Key is required'),
  load_balancing_weight: yup.number()
    .min(1, 'Priority must be between 1 and 10')
    .max(10, 'Priority must be between 1 and 10')
    .required('Priority/Weight is required'),
  status: yup.string().oneOf(['Active', 'Inactive']).required('Status is required'),
});

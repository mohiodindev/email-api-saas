import * as yup from 'yup';

export const userSchema = yup.object().shape({
  email: yup.string().email('Must be a valid email address').required('Email is required'),
  status: yup.string().oneOf(['Active', 'Suspended'], 'Invalid status').required('Status is required'),
});

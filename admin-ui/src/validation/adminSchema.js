import * as yup from 'yup';

export const adminSchema = yup.object().shape({
  name: yup.string().required('Name is required'),
  email: yup.string().email('Must be a valid email address').required('Email is required'),
  role: yup.string().oneOf(['super_admin', 'support', 'viewer'], 'Invalid role').required('Role is required'),
});

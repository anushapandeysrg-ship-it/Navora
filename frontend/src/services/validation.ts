// Mirrors backend/src/validators/authValidator.ts. The backend stays authoritative.
export type FieldErrors = Record<string, string>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLogin(v: { email: string; password: string }): FieldErrors {
  const errors: FieldErrors = {};
  if (!EMAIL.test(v.email)) errors.email = 'Enter a valid email address';
  if (!v.password) errors.password = 'Password is required';
  return errors;
}

export function validateRegister(v: {
  firstName: string; lastName: string; email: string; organizationName: string; password: string;
}): FieldErrors {
  const errors: FieldErrors = {};
  if (!v.firstName) errors.firstName = 'First name is required';
  if (!v.lastName) errors.lastName = 'Last name is required';
  if (v.organizationName.length < 2) errors.organizationName = 'At least 2 characters';
  if (!EMAIL.test(v.email)) errors.email = 'Enter a valid email address';
  if (v.password.length < 8 || !/[A-Z]/.test(v.password) || !/[0-9]/.test(v.password)) {
    errors.password = 'Min 8 characters with 1 uppercase letter and 1 number';
  }
  return errors;
}

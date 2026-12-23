import { baseApi } from './baseApi';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface LoginResponse {
  access_token: string;
  user: {
    id: string;
    email: string;
    role: string;
    isActive: boolean;
    student?: {
      id: string;
      fullName: string;
      admissionNumber: string;
      classroom: { id: string; name: string; grade: string; section: string };
    };
    teacher?: {
      id: string;
      fullName: string;
      employeeId: string;
      designation: string | null;
    };
  };
}

export interface ForgotPasswordResponse {
  message: string;
  resetToken?: string; // some backends return token directly
}

export interface ResetPasswordPayload {
  token: string;
  newPassword: string;
}

export interface AuthResponse {
  message?: string;
  [key: string]: unknown;
}

export const authApi = baseApi.injectEndpoints({
  // Dev hot reload can evaluate this module twice; re-injecting the same endpoints is expected there.
  overrideExisting: process.env.NODE_ENV === "development",
  endpoints: (builder) => ({
    login: builder.mutation<LoginResponse, LoginPayload>({
      query: (body) => ({
        url: '/auth/login',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Auth'],
    }),

    forgotPassword: builder.mutation<AuthResponse, { email: string }>({
      query: (body) => ({
        url: '/auth/forgot-password',
        method: 'POST',
        body,
      }),
    }),

    /** A new token for the signed-in user; called while the person is active. */
    refreshToken: builder.mutation<{ access_token: string }, void>({
      query: () => ({ url: '/auth/refresh', method: 'POST' }),
    }),

    resetPassword: builder.mutation<AuthResponse, ResetPasswordPayload>({
      query: (body) => ({
        url: '/auth/reset-password',
        method: 'POST',
        body,
      }),
    }),
  }),
});

export const { useLoginMutation, useForgotPasswordMutation, useResetPasswordMutation, useRefreshTokenMutation } = authApi;
import { Alert, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL || 'https://proyecto-idgs9-v1.onrender.com';
const APP_TOKEN = process.env.EXPO_PUBLIC_API_APP_TOKEN || '';

let onUnauthorizedCallback = null;

export const registerUnauthorizedCallback = (callback) => {
  onUnauthorizedCallback = callback;
};

export const getStoredToken = async () => {
  if (Platform.OS === 'web') return localStorage.getItem('utr_token');
  return await SecureStore.getItemAsync('utr_token');
};

export const apiFetch = async (endpoint, options = {}) => {
  const { method = 'GET', body = null, headers = {}, timeoutMs = 35000 } = options;

  const userToken = await getStoredToken();

  const requestHeaders = {
    'Content-Type': 'application/json',
    'x-api-token': APP_TOKEN,
    ...(userToken ? { Authorization: `Bearer ${userToken}` } : {}),
    ...headers,
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const hasWriteMethod = ['POST', 'PUT', 'PATCH'].includes(method.toUpperCase());
  const serializedBody =
    body !== null ? JSON.stringify(body) : hasWriteMethod ? JSON.stringify({}) : undefined;

  try {
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      method,
      headers: requestHeaders,
      signal: controller.signal,
      ...(serializedBody !== undefined ? { body: serializedBody } : {}),
    });

    clearTimeout(timer);
    const data = await response.json().catch(() => ({}));

    if (response.status === 401) {
      if (!endpoint.includes('/auth/login') && onUnauthorizedCallback) {
        onUnauthorizedCallback();
      }
      throw {
        status: 401,
        message: data.message || 'Credenciales inválidas o sesión expirada.',
      };
    }

    if (response.status === 403) {
      const errorMsg = data.message || 'Acceso restringido: No tienes permisos para esta acción.';
      Alert.alert('Acceso restringido', errorMsg);
      throw { status: 403, message: errorMsg };
    }

    if (!response.ok) {
      console.log(`[API Error] ${method} ${endpoint} (${response.status}):`, JSON.stringify(data));

      let detail = data.message || data.error || `Error HTTP ${response.status}`;
      const rawIssues = data.errors || data.issues || data.detalles || data.details;

      if (Array.isArray(rawIssues) && rawIssues.length > 0) {
        const fields = rawIssues
          .map((e) => {
            const path = Array.isArray(e.path) ? e.path.join('.') : e.field || '';
            const msg = e.msg || e.message || JSON.stringify(e);
            return path ? `${path}: ${msg}` : msg;
          })
          .join(' · ');
        detail = `${detail}: ${fields}`;
      } else if (Object.keys(data).length > 1) {
        detail = `${detail} · ${JSON.stringify(data)}`;
      }

      throw {
        status: response.status,
        message: detail,
      };
    }

    return data;
  } catch (error) {
    clearTimeout(timer);
    if (error.name === 'AbortError') {
      throw {
        status: 408,
        message: 'El servidor tardó demasiado en despertar. Intenta nuevamente.',
      };
    }
    if (error.status) throw error;
    throw {
      status: 500,
      message: 'Error de conexión con el servidor. Verifica tu internet.',
    };
  }
};
# 📱 Sistema de Gestión Deportiva UTR — Aplicación Móvil (`GestionDeportivaApp`)

Aplicación móvil nativa multiplataforma (Android / iOS) desarrollada con **React Native** y **Expo**, diseñada para optimizar el préstamo, seguimiento y devolución de material deportivo dentro de la Universidad Tecnológica El Retoño (UTR).

## 🎯 Propósito del Proyecto
Facilitar a los **estudiantes** la solicitud rápida de equipamiento deportivo y la generación de pases digitales con código QR, mientras brinda a la **Coordinación Deportiva (Administradores)** una herramienta portátil con escáner QR nativo para recibir material en cancha y gestionar el inventario en tiempo real.

---

## ✨ Funcionalidades Principales

### 👤 Módulo de Estudiantes (`USER`)
* **Autenticación Segura:** Inicio de sesión institucional con almacenamiento cifrado de tokens mediante `expo-secure-store`.
* **Catálogo Deportivo en Tiempo Real:** Visualización de artículos disponibles por disciplina, estado físico (`NUEVO`, `BUENO`, `DESGASTADO`) y stock actualizado.
* **Solicitud de Préstamos:** Registro ágil indicando cantidad y cancha/actividad a realizar.
* **Mis Préstamos y Pase QR (Pantalla B3):** Consulta de historial de préstamos activos/devueltos y generación automática de un **Código QR único por folio** (`UTR_LOAN_RETURN`) para agilizar la entrega física.

### 🛡️ Panel de Administración (`ADMIN` — Pantalla B4)
Dividido en las 3 secciones operativas requeridas:
1. **Recepción de Material y Escáner QR:**
   * Escáner de cámara nativa (`expo-camera`) para leer el Pase QR del estudiante o ingreso manual por folio.
   * Modal de recepción con selector obligatorio de condición física (`BUENO` / `DAÑADO`) e input de observaciones, restaurando automáticamente el stock disponible.
2. **Alta y Edición de Ítems:**
   * Gestión completa del inventario deportivo (código interno, nombre, disciplina, estado físico y cantidad total).
3. **Gestión de Usuarios:**
   * Directorio con buscador por matrícula, nombre o correo, asignación de roles (`USER` / `ADMIN`) y baja de cuentas.

---

## 🛠️ Stack Tecnológico
* **Framework:** React Native + Expo SDK
* **Navegación:** React Navigation / Expo Router
* **Cámara y Escaneo:** `expo-camera` (soporte nativo QR)
* **Almacenamiento Seguro:** `expo-secure-store`
* **Backend & API:** Consumo REST API alojada en Render (`https://proyecto-idgs9-v1.onrender.com`)
* **Compilación y Distribución:** EAS Build (generación de `.apk` para Android)

---

## 🚀 Instalación y Ejecución Local

1. **Clonar el repositorio e instalar dependencias:**
   ```bash
   git clone <URL_DEL_REPOSITORIO_MOVIL>
   cd GestionDeportivaApp
   npm install
   ```

2. **Configurar variables de entorno:**
   Crea un archivo `.env` en la raíz del proyecto con las siguientes claves:
   ```env
   EXPO_PUBLIC_API_BASE_URL=https://proyecto-idgs9-v1.onrender.com
   EXPO_PUBLIC_API_APP_TOKEN=<TU_TOKEN_DE_APLICACION>
   ```

3. **Ejecutar en modo desarrollo (Expo Go):**
   ```bash
   npx expo start
   ```
   Escanea el código QR en terminal utilizando **Expo Go** (Android) o la app de **Cámara** (iOS).

---

## 📦 Compilación de APK (EAS Build)
El proyecto incluye la configuración en `eas.json` bajo el perfil `preview` para generar el instalador Android (`.apk`):
```bash
eas build -p android --profile preview
```

# 🛡️ VIGÍA – SAFE VISION
### Sistema Inteligente de Videovigilancia y Detección de Amenazas mediante Inteligencia Artificial

## 📌 Descripción

**Vigía – Safe Vision** es un sistema de videovigilancia inteligente desarrollado para apoyar la seguridad mediante el uso de inteligencia artificial y visión por computadora.

El proyecto permite analizar imágenes y utilizar cámaras para identificar posibles amenazas, como armas de fuego y cuchillos, generando alertas cuando se detectan objetos sospechosos.

El sistema cuenta con una aplicación web que permite gestionar cámaras, visualizar detecciones y administrar las alertas generadas.

## 🎯 Objetivo del proyecto

Desarrollar una plataforma de seguridad inteligente que integre visión artificial, procesamiento de imágenes y tecnologías web para facilitar la detección de posibles amenazas y mejorar el monitoreo de espacios.

## ⚙️ Tecnologías utilizadas

### Backend
- Python
- FastAPI
- SQLAlchemy
- PostgreSQL
- JWT (JSON Web Tokens)
- OpenCV
- Ultralytics YOLO
- Pydantic

### Frontend
- React
- Vite
- JavaScript
- Tailwind CSS
- Lucide React

### Inteligencia artificial
- YOLO para detección de objetos.
- OpenCV para procesamiento de imágenes y captura de cámara.
- Modelo personalizado `knife_model.pt` para detección de armas.

## 🚀 Funcionalidades principales

### 🔐 Autenticación
- Registro e inicio de sesión.
- Autenticación mediante tokens JWT.
- Protección de rutas y endpoints.
- Renovación de tokens.
- Gestión de sesiones de usuario.

### 📷 Gestión de cámaras
- Visualización de cámaras.
- Captura de imágenes mediante cámara.
- Transmisión y monitoreo de video.
- Integración con el sistema de detección.

### 🤖 Detección mediante inteligencia artificial
- Análisis de imágenes.
- Detección de cuchillos.
- Detección de armas de fuego mediante el modelo correspondiente.
- Procesamiento de imágenes con YOLO.
- Visualización de resultados de detección.

### 🚨 Sistema de alertas
- Generación de alertas ante detecciones.
- Comunicación mediante WebSockets.
- Actualización de eventos en tiempo real.
- Visualización de incidentes.

### 📊 Panel administrativo
- Panel principal.
- Gestión de usuarios.
- Gestión de incidentes.
- Historial de eventos.
- Gestión de evidencias.
- Estadísticas.
- Contactos y planes de seguridad.

## 📁 Estructura del proyecto

```text
Backend_IA-main/
│
├── app/
│   ├── ai/
│   │   ├── pipeline.py
│   │   └── weapon_detector.py
│   │
│   ├── core/
│   │   ├── config.py
│   │   ├── database.py
│   │   └── security.py
│   │
│   ├── models/
│   ├── repositories/
│   ├── routers/
│   ├── schemas/
│   ├── services/
│   │
│   └── main.py
│
├── frontend_vite_backup/
│   ├── src/
│   │   ├── api/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   └── pages/
│   │
│   ├── public/
│   ├── package.json
│   └── vite.config.js
│
├── knife_model.pt
├── requirements.txt
├── .env
└── README.md
```

*La estructura representa los componentes principales del proyecto. Algunos archivos pueden variar según la versión.*

## 💻 Instalación y ejecución

### 1. Clonar el repositorio

```bash
git clone URL_DEL_REPOSITORIO
```

Entrar al proyecto:

```bash
cd Backend_IA-main
```

### 2. Configurar el backend

Crear un entorno virtual:

```powershell
python -m venv venv
```

Activar el entorno virtual:

```powershell
.\venv\Scripts\Activate.ps1
```

Instalar dependencias:

```powershell
pip install -r requirements.txt
```

Configurar las variables de entorno necesarias en un archivo `.env`, incluyendo la conexión a PostgreSQL y la clave secreta utilizada para JWT.

Iniciar el servidor:

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Backend:

http://127.0.0.1:8000

Documentación Swagger:

http://127.0.0.1:8000/docs

### 3. Configurar el frontend

Abrir otra terminal:

```powershell
cd frontend_vite_backup
```

Instalar dependencias:

```powershell
npm install
```

Iniciar el servidor de desarrollo:

```powershell
npm run dev
```

Frontend:

http://localhost:5173

## 🗄️ Base de datos

El proyecto utiliza PostgreSQL para almacenar información relacionada con:

- Usuarios.
- Incidentes.
- Cámaras.
- Evidencias.
- Contactos.
- Información del sistema.

Es necesario configurar correctamente la conexión a la base de datos antes de iniciar el backend.

## 🔒 Seguridad

El sistema incorpora mecanismos de seguridad como:

- Autenticación mediante JWT.
- Protección de endpoints.
- Validación de usuarios activos.
- Control de acceso a recursos protegidos.
- Gestión de tokens de acceso y renovación.

**Importante:** No subir archivos `.env`, contraseñas, tokens, claves secretas ni información privada al repositorio.

## 🧪 Estado del desarrollo

El proyecto cuenta con los siguientes componentes desarrollados e integrados:

- Backend con FastAPI.
- Frontend con React y Vite.
- Conexión con PostgreSQL.
- Sistema de autenticación JWT.
- API para análisis de imágenes.
- Integración de YOLO para detección de objetos.
- Comunicación mediante WebSockets.
- Panel web de administración y monitoreo.

El proyecto continúa en desarrollo, con mejoras en la integración de cámaras, detección en tiempo real y sistema de alertas.

## 👨‍💻 Autor

**Alan Martinez**

Proyecto de desarrollo de software enfocado en inteligencia artificial, visión por computadora y seguridad inteligente.

---

### 📄 Licencia

Proyecto desarrollado con fines educativos y tecnológicos.
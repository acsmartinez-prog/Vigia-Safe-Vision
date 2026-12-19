"""
Servicio de Lógica de Negocio para Autenticación, Registro,
JWT y Control de Sesiones (Vigía).
"""

from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
import jwt

from app.models.user import User
from app.models.enums import UserStatus, UserRole

from app.schemas.auth import (
    TokenResponse,
    UserResponse,
    RegisterRequest,
)

from app.schemas.user import UserCreate

from app.repositories.user_repository import UserRepository
from app.services.audit_service import AuditService

from app.core.security import (
    verify_password,
    get_password_hash,
    create_access_token,
    create_refresh_token,
    decode_token,
    revoke_token,
    is_token_revoked,
)

from app.core.config import settings


class AuthService:

    def __init__(self, db: Session):
        self.db = db
        self.repo = UserRepository(db)

    # ==========================================
    # REGISTRO DE USUARIOS
    # ==========================================

    def register(
        self,
        register_data: RegisterRequest,
        client_ip: Optional[str] = None,
    ) -> UserResponse:

        email = str(register_data.email).lower().strip()
        name = register_data.name.strip()

        if len(name) < 2:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="El nombre debe tener al menos 2 caracteres.",
            )

        # Comprobar si el correo ya está registrado
        existing_user = self.repo.get_by_email(email)

        if existing_user:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Este correo electrónico ya está registrado.",
            )

        # Crear usuario sin permitir que el cliente elija su rol
        user_data = UserCreate(
            name=name,
            email=email,
            password=register_data.password,
            role=UserRole.OPERATOR,
            status=UserStatus.ACTIVE,
        )

        # Generar hash seguro de la contraseña
        password_hash = get_password_hash(register_data.password)

        try:
            user = self.repo.create(
                user_in=user_data,
                password_hash=password_hash,
            )

        except IntegrityError:
            self.db.rollback()

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Este correo electrónico ya está registrado.",
            )

        # Registrar evento de auditoría
        AuditService.log_event(
            accion="REGISTRO_USUARIO",
            entidad="users",
            entidad_id=user.id,
            usuario_id=user.id,
            detalles=f"Nuevo usuario registrado: '{user.email}'.",
            ip_origen=client_ip,
        )

        # Mensaje en la terminal del backend
        print(
            f"[REGISTRO EXITOSO] Usuario: {user.name} | "
            f"Correo: {user.email} | ID: {user.id}"
        )

        return UserResponse.model_validate(user)

    # ==========================================
    # INICIAR SESIÓN
    # ==========================================

    def login(
        self,
        identifier: str,
        password: str,
        client_ip: Optional[str] = None,
    ) -> TokenResponse:

        user = self.repo.get_by_email(identifier)

        if not user:
            AuditService.log_event(
                accion="LOGIN_FALLIDO",
                entidad="users",
                detalles=f"Intento de acceso fallido: correo '{identifier}' no existe.",
                ip_origen=client_ip,
            )

            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Credenciales de acceso incorrectas.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        if user.status != UserStatus.ACTIVE or user.deleted_at is not None:
            AuditService.log_event(
                accion="LOGIN_BLOQUEADO",
                entidad="users",
                entidad_id=user.id,
                usuario_id=user.id,
                detalles=f"Acceso denegado: cuenta '{user.email}' está inactiva.",
                ip_origen=client_ip,
            )

            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Esta cuenta de usuario ha sido desactivada. Contacte al personal administrador.",
            )

        if not verify_password(password, user.password_hash):
            AuditService.log_event(
                accion="LOGIN_FALLIDO",
                entidad="users",
                entidad_id=user.id,
                usuario_id=user.id,
                detalles=f"Intento de acceso fallido: contraseña incorrecta para '{user.email}'.",
                ip_origen=client_ip,
            )

            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Credenciales de acceso incorrectas.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        access_token = create_access_token(
            subject=user.email,
            user_id=user.id,
            rol=user.role.value,
        )

        refresh_token = create_refresh_token(
            subject=user.email,
            user_id=user.id,
            rol=user.role.value,
        )

        AuditService.log_event(
            accion="LOGIN_EXITOSO",
            entidad="users",
            entidad_id=user.id,
            usuario_id=user.id,
            detalles=f"Inicio de sesión exitoso para '{user.email}' [Rol: {user.role.value}].",
            ip_origen=client_ip,
        )

        return TokenResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            token_type="bearer",
            expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            user=UserResponse.model_validate(user),
        )

    # ==========================================
    # RENOVAR TOKEN
    # ==========================================

    def refresh_access_token(
        self,
        refresh_token_str: str,
        client_ip: Optional[str] = None,
    ) -> TokenResponse:

        credentials_exception = HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token de refresco inválido o expirado.",
            headers={"WWW-Authenticate": "Bearer"},
        )

        if is_token_revoked(refresh_token_str):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="El token de refresco ha sido revocado. Inicie sesión nuevamente.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        try:
            payload = decode_token(refresh_token_str)

            if payload.get("type") != "refresh":
                raise credentials_exception

            user_id = payload.get("user_id")

            if not user_id:
                raise credentials_exception

        except jwt.PyJWTError:
            raise credentials_exception

        user = self.repo.get_by_id(user_id)

        if not user or user.status != UserStatus.ACTIVE or user.deleted_at is not None:
            raise credentials_exception

        new_access_token = create_access_token(
            subject=user.email,
            user_id=user.id,
            rol=user.role.value,
        )

        new_refresh_token = create_refresh_token(
            subject=user.email,
            user_id=user.id,
            rol=user.role.value,
        )

        revoke_token(refresh_token_str)

        AuditService.log_event(
            accion="REFRESH_TOKEN",
            entidad="users",
            entidad_id=user.id,
            usuario_id=user.id,
            detalles=f"Token renovado mediante refresh token para '{user.email}'.",
            ip_origen=client_ip,
        )

        return TokenResponse(
            access_token=new_access_token,
            refresh_token=new_refresh_token,
            token_type="bearer",
            expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            user=UserResponse.model_validate(user),
        )

    # ==========================================
    # CERRAR SESIÓN
    # ==========================================

    def logout(
        self,
        token_str: str,
        user: User,
        client_ip: Optional[str] = None,
    ) -> bool:

        revoke_token(token_str)

        AuditService.log_event(
            accion="LOGOUT",
            entidad="users",
            entidad_id=user.id,
            usuario_id=user.id,
            detalles=f"Cierre de sesión de '{user.email}' y revocación de token.",
            ip_origen=client_ip,
        )

        return True

    # ==========================================
    # CAMBIAR CONTRASEÑA
    # ==========================================

    def change_password(
        self,
        user: User,
        current_password: str,
        new_password: str,
        client_ip: Optional[str] = None,
    ) -> bool:

        if not verify_password(current_password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="La contraseña actual proporcionada es incorrecta.",
            )

        if current_password == new_password:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="La nueva contraseña no puede ser idéntica a la anterior.",
            )

        user.password_hash = get_password_hash(new_password)

        self.db.commit()
        self.db.refresh(user)

        AuditService.log_event(
            accion="CAMBIO_PASSWORD",
            entidad="users",
            entidad_id=user.id,
            usuario_id=user.id,
            detalles=f"Contraseña actualizada exitosamente para '{user.email}'.",
            ip_origen=client_ip,
        )

        return True
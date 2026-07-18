# backend/api/auth.py

import os
import requests
from fastapi import APIRouter, HTTPException, status
from fastapi.responses import JSONResponse
import json
from typing import Dict, Any
from dotenv import load_dotenv
from pathlib import Path

from backend.models.oauth import (
    OAuthCallbackRequest,
    RefreshTokenRequest,
    SpotifyTokenResponse,
    YouTubeTokenResponse,
    UserInfo,
    OAuthError
)
from backend.services.youtube_api import get_client_config

import logging

# Setup a logger instance for this module
logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)

# Add a basic console handler
console_handler = logging.StreamHandler()
formatter = logging.Formatter('%(asctime)s - %(levelname)s - %(message)s')
console_handler.setFormatter(formatter)

# Add handler only if not already added
if not logger.handlers:
    logger.addHandler(console_handler)


router = APIRouter()
backend_dir = Path(__file__).parent.parent.resolve()
load_dotenv(backend_dir / ".env")


def get_google_client_secret(client_info: Dict[str, Any]) -> str:
    """
    Resolve the Google OAuth client secret.
    Prefers explicit environment variables over the (possibly stale) client config file.
    """
    return (
        os.getenv("GOOGLE_CLIENT_SECRET2")
        or os.getenv("GOOGLE_CLIENT_SECRET")
        or client_info.get("client_secret", "")
    )

@router.post("/spotify/callback", response_model=SpotifyTokenResponse)
async def spotify_oauth_callback(request: OAuthCallbackRequest):
    """
    Exchange Spotify authorization code for access token

    Args:
        request: OAuthCallbackRequest containing the authorization code and redirect URI.
    Returns:
        SpotifyTokenResponse: Contains the access token, refresh token, user info, and other details
    """
    try:
        logger.info(f"[SpotifyOAuth] - Received callback request: code={request.code[:10]}..., redirect_uri={request.redirect_uri}")
        
        # Spotify token exchange endpoint
        token_url = "https://accounts.spotify.com/api/token"
        
        # Prepare token exchange data
        token_data = {
            "grant_type": "authorization_code",
            "code": request.code,
            "redirect_uri": request.redirect_uri,
            "client_id": os.getenv("SPOTIFY_CLIENT_ID"),
            "client_secret": os.getenv("SPOTIFY_CLIENT_SECRET"),
        }
        
        logger.info(f"[SpotifyOAuth] - Exchanging code for token with Spotify")
        
        # Exchange code for token
        response = requests.post(token_url, data=token_data)
        
        if not response.ok:
            error_data = response.json() if response.headers.get('content-type') == 'application/json' else {}
            logger.error(f"[SpotifyOAuth] - Token exchange failed: {response.status_code}, {error_data}")
            
            # Only expose detailed errors in development
            error_message = "Failed to authenticate with Spotify"
            if os.getenv("ENVIRONMENT") == "development":
                error_message = f"Spotify token exchange failed: {error_data.get('error_description', response.text)}"
            
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=error_message
            )
        
        token_response = response.json()
        logger.info(f"[SpotifyOAuth] - Token exchange successful")
        
        # Get user info using the access token
        user_info = None
        try:
            user_response = requests.get(
                "https://api.spotify.com/v1/me",
                headers={"Authorization": f"Bearer {token_response['access_token']}"}
            )
            if user_response.ok:
                user_data = user_response.json()
                user_info = {
                    "id": user_data["id"],
                    "name": user_data["display_name"],
                    "email": user_data.get("email"),
                    "image": user_data["images"][0]["url"] if user_data["images"] else None,
                    "platform": "spotify"
                }
                logger.info(f"[SpotifyOAuth] - Retrieved user info for: {user_info['name']}")
        except Exception as e:
            logger.error(f"[SpotifyOAuth] - Failed to get user info: {e}")
        
        return SpotifyTokenResponse(
            access_token=token_response["access_token"],
            refresh_token=token_response.get("refresh_token"),
            expires_in=token_response["expires_in"],
            token_type=token_response["token_type"],
            scope=token_response["scope"],
            user_info=user_info
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[SpotifyOAuth] - Unexpected error: {e}")
        
        # Only expose detailed errors in development
        error_message = "An error occurred during authentication"
        if os.getenv("ENVIRONMENT") == "development":
            error_message = f"OAuth callback failed: {str(e)}"
        
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=error_message
        )

@router.post("/youtube/callback", response_model=YouTubeTokenResponse)
async def youtube_oauth_callback(request: OAuthCallbackRequest):
    """
    Exchange Google/YouTube authorization code for access token
    Args:
        request: OAuthCallbackRequest containing the authorization code and redirect URI.
    Returns:
        YouTubeTokenResponse: Contains the access token, refresh token, user info, and other
    """
    try:
        logger.info(f"[YouTubeOAuth] - Received callback request: code={request.code[:10]}..., redirect_uri={request.redirect_uri}")
        
        # Load Google client secrets using shared function
        try:
            google_secrets = get_client_config()
        except (FileNotFoundError, ValueError) as e:
            logger.error(f"[YouTubeOAuth] - Failed to load client config: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Google client configuration not available"
            )
        
        client_info = google_secrets.get("web") or google_secrets.get("installed")
        if not client_info:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Invalid Google client configuration format"
            )
        
        # Google token exchange endpoint
        token_url = "https://oauth2.googleapis.com/token"
        
        # Prepare token exchange data
        token_data = {
            "grant_type": "authorization_code",
            "code": request.code,
            "redirect_uri": request.redirect_uri,
            "client_id": client_info["client_id"],
            "client_secret": get_google_client_secret(client_info),
        }
        
        logger.info(f"[YouTubeOAuth] - Exchanging code for token with Google")
        logger.info(f"[YouTubeOAuth] - Redirect URI: {request.redirect_uri}")
        logger.info(f"[YouTubeOAuth] - Client ID configured: Yes")
        
        # Exchange code for token
        response = requests.post(token_url, data=token_data)
        
        if not response.ok:
            error_data = response.json() if response.headers.get('content-type') == 'application/json' else {}
            logger.error(f"[YouTubeOAuth] - Token exchange failed: {response.status_code}, {error_data}")
            logger.error(f"[YouTubeOAuth] - Request redirect_uri: {token_data['redirect_uri']}")
            
            # Only expose detailed errors in development
            error_message = "Failed to authenticate with YouTube"
            if os.getenv("ENVIRONMENT") == "development":
                error_message = f"Google token exchange failed: {error_data.get('error_description', response.text)}"
            
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=error_message
            )
        
        token_response = response.json()
        logger.info(f"[YouTubeOAuth] - Token exchange successful")
        
        # Get user info using the access token
        user_info = None
        try:
            user_response = requests.get(
                "https://www.googleapis.com/oauth2/v2/userinfo",
                headers={"Authorization": f"Bearer {token_response['access_token']}"}
            )
            if user_response.ok:
                user_data = user_response.json()
                user_info = {
                    "id": user_data["id"],
                    "name": user_data["name"],
                    "email": user_data.get("email"),
                    "image": user_data.get("picture"),
                    "platform": "youtube"
                }
                logger.info(f"[YouTubeOAuth] - Retrieved user info for: {user_info['name']}")
        except Exception as e:
            logger.error(f"[YouTubeOAuth] - Failed to get user info: {e}")
        
        return YouTubeTokenResponse(
            access_token=token_response["access_token"],
            refresh_token=token_response.get("refresh_token"),
            expires_in=token_response["expires_in"],
            token_type=token_response["token_type"],
            scope=token_response["scope"],
            user_info=user_info
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[YouTubeOAuth] - Unexpected error: {e}")
        
        # Only expose detailed errors in development
        error_message = "An error occurred during authentication"
        if os.getenv("ENVIRONMENT") == "development":
            error_message = f"OAuth callback failed: {str(e)}"
        
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=error_message
        )

@router.post("/spotify/refresh", response_model=SpotifyTokenResponse)
async def spotify_refresh_token(request: RefreshTokenRequest):
    """
    Exchange a Spotify refresh token for a new access token.

    Args:
        request: RefreshTokenRequest containing the refresh token.
    Returns:
        SpotifyTokenResponse: New access token (and possibly a rotated refresh token).
    """
    try:
        logger.info("[SpotifyRefresh] - Received token refresh request")

        response = requests.post(
            "https://accounts.spotify.com/api/token",
            data={
                "grant_type": "refresh_token",
                "refresh_token": request.refresh_token,
                "client_id": os.getenv("SPOTIFY_CLIENT_ID"),
                "client_secret": os.getenv("SPOTIFY_CLIENT_SECRET"),
            },
            timeout=15,
        )

        if not response.ok:
            error_data = response.json() if response.headers.get('content-type', '').startswith('application/json') else {}
            logger.error(f"[SpotifyRefresh] - Refresh failed: {response.status_code}, {error_data}")

            error_message = "Spotify session expired. Please reconnect your Spotify account."
            if os.getenv("ENVIRONMENT") == "development":
                error_message = f"Spotify token refresh failed: {error_data.get('error_description', response.text)}"

            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=error_message
            )

        token_response = response.json()
        logger.info("[SpotifyRefresh] - Token refresh successful")

        return SpotifyTokenResponse(
            access_token=token_response["access_token"],
            # Spotify may rotate the refresh token; fall back to the one we were given
            refresh_token=token_response.get("refresh_token", request.refresh_token),
            expires_in=token_response.get("expires_in", 3600),
            token_type=token_response.get("token_type", "Bearer"),
            scope=token_response.get("scope", ""),
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[SpotifyRefresh] - Unexpected error: {e}")

        error_message = "An error occurred while refreshing authentication"
        if os.getenv("ENVIRONMENT") == "development":
            error_message = f"Spotify token refresh failed: {str(e)}"

        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=error_message
        )


@router.post("/youtube/refresh", response_model=YouTubeTokenResponse)
async def youtube_refresh_token(request: RefreshTokenRequest):
    """
    Exchange a Google/YouTube refresh token for a new access token.

    Args:
        request: RefreshTokenRequest containing the refresh token.
    Returns:
        YouTubeTokenResponse: New access token. Google does not rotate refresh tokens,
        so the original refresh token is returned back.
    """
    try:
        logger.info("[YouTubeRefresh] - Received token refresh request")

        try:
            google_secrets = get_client_config()
        except (FileNotFoundError, ValueError) as e:
            logger.error(f"[YouTubeRefresh] - Failed to load client config: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Google client configuration not available"
            )

        client_info = google_secrets.get("web") or google_secrets.get("installed")
        if not client_info:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Invalid Google client configuration format"
            )

        response = requests.post(
            "https://oauth2.googleapis.com/token",
            data={
                "grant_type": "refresh_token",
                "refresh_token": request.refresh_token,
                "client_id": client_info["client_id"],
                "client_secret": get_google_client_secret(client_info),
            },
            timeout=15,
        )

        if not response.ok:
            error_data = response.json() if response.headers.get('content-type', '').startswith('application/json') else {}
            logger.error(f"[YouTubeRefresh] - Refresh failed: {response.status_code}, {error_data}")

            error_message = "YouTube session expired. Please reconnect your YouTube account."
            if os.getenv("ENVIRONMENT") == "development":
                error_message = f"Google token refresh failed: {error_data.get('error_description', response.text)}"

            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=error_message
            )

        token_response = response.json()
        logger.info("[YouTubeRefresh] - Token refresh successful")

        return YouTubeTokenResponse(
            access_token=token_response["access_token"],
            refresh_token=request.refresh_token,
            expires_in=token_response.get("expires_in", 3600),
            token_type=token_response.get("token_type", "Bearer"),
            scope=token_response.get("scope", ""),
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[YouTubeRefresh] - Unexpected error: {e}")

        error_message = "An error occurred while refreshing authentication"
        if os.getenv("ENVIRONMENT") == "development":
            error_message = f"Google token refresh failed: {str(e)}"

        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=error_message
        )


@router.get("/status")
async def auth_status():
    """
    Check if OAuth credentials are configured correctly
    """
    try:
        # Check YouTube configuration (either file or environment variable)
        youtube_configured = False
        if os.getenv("YOUTUBE_CLIENT_CONFIG"):
            # Serverless configuration via environment variable
            youtube_configured = True
        elif os.getenv("YOUTUBE_CLIENT_JSON"):
            # File-based configuration
            client_json_path = os.getenv("YOUTUBE_CLIENT_JSON", "")
            youtube_configured = bool(client_json_path and os.path.exists(client_json_path))
        
        status_info = {
            "spotify_configured": bool(os.getenv("SPOTIFY_CLIENT_ID") and os.getenv("SPOTIFY_CLIENT_SECRET")),
            "youtube_configured": youtube_configured,
            "message": "OAuth configuration status"
        }
        
        logger.info(f"[AuthStatus] - Configuration check: {status_info}")
        return status_info
        
    except Exception as e:
        logger.error(f"[AuthStatus] - Error checking status: {e}")
        
        # Only expose detailed errors in development
        error_message = "Failed to check authentication status"
        if os.getenv("ENVIRONMENT") == "development":
            error_message = f"Failed to check auth status: {str(e)}"
        
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=error_message
        )
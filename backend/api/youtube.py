from fastapi import APIRouter, HTTPException, Query, Header
from typing import Annotated, Optional
from backend.services.youtube_api import (
    get_authenticated_service,
    get_authenticated_service_with_token,
    get_user_playlists,
    get_video_titles_from_playlist,
    extract_playlist_id
)


router = APIRouter()


@router.get("/playlists", tags=["YouTube"])
def list_my_playlists(
    youtube_token: Optional[str] = Header(None, alias="X-YouTube-Token")
) -> dict:
    """
    Lists all playlists owned by the authenticated user.

    Args:
        youtube_token: User's YouTube access token from header

    Returns:
        dict: The user's playlists with id, title, thumbnail, item count and URL.
    """
    if not youtube_token:
        raise HTTPException(
            status_code=401,
            detail="Missing YouTube authentication token. Please reconnect your YouTube account."
        )

    youtube = get_authenticated_service_with_token(youtube_token)
    if not youtube:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired YouTube token. Please reconnect your YouTube account."
        )

    try:
        playlists = get_user_playlists(youtube)
        return {"status": "success", "playlists": playlists}
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Failed to load YouTube playlists: {str(e)}")

@router.get("/titles", tags=["YouTube"])
def fetch_titles(
    playlist_url: Annotated[
        str,
        Query(
            ..., 
            title="YouTube Playlist url", 
            description="The link to the YouTube playlist"
        )
    ] = None
) -> dict:
    """
    Fetches video titles from a YouTube playlist.
    
    Args:
        playlist_url (str): The YouTube playlist url.

    Returns:
        dict: A list of video titles.
    """
    try:
        playlist_id = extract_playlist_id(playlist_url)
        if not playlist_id:
            raise HTTPException(status_code=400, detail="Playlist id couldn't be extracted")
        
        youtube = get_authenticated_service()
        if not youtube:
            raise HTTPException(status_code=500, detail="YouTube API client not authenticated")
        
        titles = get_video_titles_from_playlist(youtube, playlist_id)
        return {"status": "success", "titles": titles}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

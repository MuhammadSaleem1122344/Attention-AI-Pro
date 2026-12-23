"""Input loading, validation, and webcam capture utilities."""

from io import BytesIO
from pathlib import Path
from typing import Optional, Union

import cv2
import numpy as np
from PIL import Image, ImageOps

try:  # iPhone photos are HEIC; teach Pillow to open them when the plugin is installed.
    from pillow_heif import register_heif_opener

    register_heif_opener()
except ImportError:  # pragma: no cover - optional dependency
    pass


def validate_frame(frame: Optional[np.ndarray]) -> np.ndarray:
    """Validate that a frame is a non-empty 3-channel uint8 BGR numpy array."""
    if frame is None or not isinstance(frame, np.ndarray):
        raise ValueError("Invalid frame: expected a numpy ndarray.")
    if frame.size == 0 or frame.ndim < 2:
        raise ValueError("Invalid frame: image is empty or has invalid dimensions.")

    if frame.ndim == 2:
        frame = cv2.cvtColor(frame, cv2.COLOR_GRAY2BGR)
    elif frame.ndim == 3 and frame.shape[2] == 4:
        frame = cv2.cvtColor(frame, cv2.COLOR_BGRA2BGR)
    elif frame.ndim != 3 or frame.shape[2] != 3:
        raise ValueError(f"Unsupported channel count in frame shape {frame.shape}.")

    if frame.dtype != np.uint8:
        frame = np.clip(frame, 0, 255).astype(np.uint8)

    return frame


def load_image_from_pil(pil_image: Image.Image) -> np.ndarray:
    """Convert a PIL Image (with EXIF orientation correction) to a BGR ndarray."""
    if pil_image is None:
        raise ValueError("PIL image is None.")
    oriented = ImageOps.exif_transpose(pil_image)
    rgb = np.array(oriented.convert("RGB"), dtype=np.uint8)
    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    return validate_frame(bgr)


# Refuse "decompression bomb" images (huge dimensions in a small file).
Image.MAX_IMAGE_PIXELS = 50_000_000


def load_image_from_bytes(data: Union[bytes, bytearray, memoryview]) -> np.ndarray:
    """Decode raw image bytes (e.g., from Streamlit uploader) into a BGR ndarray."""
    if not data:
        raise ValueError("Empty image byte buffer.")
    raw_bytes = bytes(data)
    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            return load_image_from_pil(img)
    except Exception:
        buffer = np.frombuffer(raw_bytes, dtype=np.uint8)
        decoded = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
        if decoded is None:
            raise ValueError("Could not decode image from provided bytes.")
        return validate_frame(decoded)


def load_image_from_path(path: Union[str, Path]) -> np.ndarray:
    """Load an image file from disk into a validated BGR ndarray."""
    img_path = Path(path)
    if not img_path.exists() or not img_path.is_file():
        raise FileNotFoundError(f"Image file not found: {img_path}")
    return load_image_from_bytes(img_path.read_bytes())


class WebcamStream:
    """Safe wrapper around OpenCV VideoCapture for live webcam reading."""

    def __init__(self, camera_index: int = 0, width: int = 640, height: int = 480) -> None:
        self.camera_index = camera_index
        self.width = width
        self.height = height
        self._cap: Optional[cv2.VideoCapture] = None

    def open(self) -> None:
        """Open the webcam device and configure frame dimensions."""
        if self._cap is not None and self._cap.isOpened():
            return
        self._cap = cv2.VideoCapture(self.camera_index)
        if not self._cap.isOpened():
            self.release()
            raise RuntimeError(
                f"Unable to access webcam at index {self.camera_index}. "
                "Ensure the camera is connected and not in use by another app."
            )
        self._cap.set(cv2.CAP_PROP_FRAME_WIDTH, self.width)
        self._cap.set(cv2.CAP_PROP_FRAME_HEIGHT, self.height)

    def read_frame(self, mirror: bool = True) -> np.ndarray:
        """Capture and return a single validated BGR frame from the webcam."""
        if self._cap is None or not self._cap.isOpened():
            raise RuntimeError("Webcam is not open. Call open() first.")
        ok, frame = self._cap.read()
        if not ok or frame is None:
            raise RuntimeError("Failed to read frame from webcam.")
        if mirror:
            frame = cv2.flip(frame, 1)
        return validate_frame(frame)

    def release(self) -> None:
        """Release the underlying VideoCapture resource."""
        if self._cap is not None:
            self._cap.release()
            self._cap = None

    def __enter__(self) -> "WebcamStream":
        self.open()
        return self

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        self.release()

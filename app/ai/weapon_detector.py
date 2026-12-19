"""
Detector de cuchillos mediante modelo YOLO especializado.
Utiliza knife_model.pt sin modificar el detector de personas.
"""

from pathlib import Path
from typing import List, Dict, Any

import cv2
from ultralytics import YOLO


class WeaponDetector:

    KNIFE_CLASS_ID = 1

    def __init__(
        self,
        person_detector,
        confidence_threshold: float = 0.35,
        device: str = "cpu"
    ):
        self.confidence_threshold = confidence_threshold
        self.device = device

        # Ruta del modelo especializado
        model_path = Path(__file__).resolve().parents[2] / "knife_model.pt"

        if not model_path.exists():
            raise FileNotFoundError(
                f"No se encontró el modelo de cuchillos: {model_path}"
            )

        # Cargar modelo especializado
        self.model = YOLO(str(model_path))

        print("Detector de cuchillos cargado correctamente")
        print("Clases:", self.model.names)

    def detect(self, frame) -> List[Dict[str, Any]]:
        """
        Detecta exclusivamente cuchillos.
        """

        results = self.model.predict(
            source=frame,
            classes=[self.KNIFE_CLASS_ID],
            conf=self.confidence_threshold,
            imgsz=640,
            device=self.device,
            verbose=False
        )

        detections = []

        for result in results:

            if result.boxes is None:
                continue

            for box in result.boxes:

                coordinates = box.xyxy[0].cpu().tolist()
                confidence = float(box.conf[0].cpu().item())

                detections.append({
                    "x1": float(coordinates[0]),
                    "y1": float(coordinates[1]),
                    "x2": float(coordinates[2]),
                    "y2": float(coordinates[3]),
                    "confidence": confidence,
                    "class_name": "knife"
                })

        return detections

    def draw_annotations(self, frame, detections):
        """
        Dibuja recuadros sobre los cuchillos detectados.
        """

        annotated = frame.copy()

        for detection in detections:

            x1 = int(detection["x1"])
            y1 = int(detection["y1"])
            x2 = int(detection["x2"])
            y2 = int(detection["y2"])

            confidence = detection["confidence"]

            cv2.rectangle(
                annotated,
                (x1, y1),
                (x2, y2),
                (0, 0, 255),
                2
            )

            label = f"CUCHILLO {confidence:.0%}"

            cv2.putText(
                annotated,
                label,
                (x1, max(y1 - 10, 20)),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.6,
                (0, 0, 255),
                2
            )

        return annotated
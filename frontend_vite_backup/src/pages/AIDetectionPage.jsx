import React, { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  Upload,
  Film,
  Cpu,
  AlertTriangle,
  Loader2,
  Camera,
  CameraOff,
  Volume2,
} from "lucide-react";
import { apiRequest } from "../api/client";

export default function AIDetectionPage({ onShowToast }) {
  const [status, setStatus] = useState(null);
  const [models, setModels] = useState([]);
  const [metrics, setMetrics] = useState(null);

  const [imageFile, setImageFile] = useState(null);
  const [analyzingImg, setAnalyzingImg] = useState(false);
  const [imgResult, setImgResult] = useState(null);

  const [videoFile, setVideoFile] = useState(null);
  const [videoPath, setVideoPath] = useState("tests/test_video.mp4");
  const [sampleRate, setSampleRate] = useState(5);
  const [analyzingVid, setAnalyzingVid] = useState(false);
  const [vidResult, setVidResult] = useState(null);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const runningRef = useRef(false);
  const timerRef = useRef(null);
  const audioContextRef = useRef(null);
  const lastAlarmRef = useRef(0);

  const [cameraRunning, setCameraRunning] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [liveResult, setLiveResult] = useState(null);
  const [knifeDetected, setKnifeDetected] = useState(false);
  const [analyzingLive, setAnalyzingLive] = useState(false);

  useEffect(() => {
    Promise.all([
      apiRequest("/api/ai/status"),
      apiRequest("/api/ai/models"),
      apiRequest("/api/ai/metrics"),
    ])
      .then(([st, mods, met]) => {
        setStatus(st);
        setModels(mods || []);
        setMetrics(met);
      })
      .catch((err) => onShowToast(err.message, "error"));
  }, []);

  const playAlarm = () => {
    try {
      const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

      if (!AudioContextClass) return;

      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContextClass();
      }

      const audio = audioContextRef.current;

      if (audio.state === "suspended") {
        audio.resume();
      }

      const oscillator = audio.createOscillator();
      const gain = audio.createGain();

      oscillator.type = "square";
      oscillator.frequency.value = 880;

      gain.gain.setValueAtTime(0.0001, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(
        0.25,
        audio.currentTime + 0.03
      );
      gain.gain.setValueAtTime(0.25, audio.currentTime + 0.25);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        audio.currentTime + 0.4
      );

      oscillator.connect(gain);
      gain.connect(audio.destination);

      oscillator.start();
      oscillator.stop(audio.currentTime + 0.42);
    } catch (error) {
      console.error("Error de alarma:", error);
    }
  };

  const containsKnife = (result) => {
    return (
      result?.senales_riesgo?.some((signal) => {
        const type = (signal.tipo || "").toLowerCase();
        const details = (signal.detalles || "").toLowerCase();

        return (
          type.includes("arma") ||
          type.includes("cuchillo") ||
          details.includes("cuchillo") ||
          details.includes("knife")
        );
      }) || false
    );
  };

  const analyzeCameraFrame = async () => {
    if (!runningRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (!video || !canvas || video.readyState < 2) {
      timerRef.current = setTimeout(analyzeCameraFrame, 500);
      return;
    }

    try {
      setAnalyzingLive(true);

      const maxWidth = 640;
      const scale = Math.min(1, maxWidth / video.videoWidth);

      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);

      const context = canvas.getContext("2d");
      context.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise((resolve) => {
        canvas.toBlob(resolve, "image/jpeg", 0.75);
      });

      if (!blob || !runningRef.current) return;

      const formData = new FormData();
      formData.append("file", blob, "camara.jpg");

      const result = await apiRequest(
        "/api/ai/analyze-image?include_annotated=true",
        {
          method: "POST",
          body: formData,
          isFormData: true,
        }
      );

      if (!runningRef.current) return;

      setLiveResult(result);

      const detected = containsKnife(result);
      setKnifeDetected(detected);

      if (
        detected &&
        Date.now() - lastAlarmRef.current > 1800
      ) {
        playAlarm();
        lastAlarmRef.current = Date.now();
      }
    } catch (error) {
      console.error("Error analizando cámara:", error);
      setCameraError(error.message || "Error analizando la cámara.");
    } finally {
      setAnalyzingLive(false);

      if (runningRef.current) {
        timerRef.current = setTimeout(analyzeCameraFrame, 900);
      }
    }
  };

  const stopCamera = () => {
    runningRef.current = false;

    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setCameraRunning(false);
    setKnifeDetected(false);
    setAnalyzingLive(false);
  };

  const startCamera = async () => {
    try {
      setCameraError("");
      setLiveResult(null);
      setKnifeDetected(false);

      const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

      if (AudioContextClass) {
        audioContextRef.current =
          audioContextRef.current || new AudioContextClass();

        await audioContextRef.current.resume();
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          "El navegador no permite acceder a la cámara. Utiliza localhost o HTTPS."
        );
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment",
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      runningRef.current = true;
      setCameraRunning(true);

      onShowToast("Cámara activada. Iniciando detección IA.", "success");

      analyzeCameraFrame();
    } catch (error) {
      console.error("Error iniciando cámara:", error);

      setCameraError(
        error.name === "NotAllowedError"
          ? "No diste permiso para utilizar la cámara."
          : error.message || "No se pudo iniciar la cámara."
      );

      stopCamera();
    }
  };

  useEffect(() => {
    return () => {
      runningRef.current = false;

      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }

      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, []);

  const handleAnalyzeImage = async (e) => {
    e.preventDefault();

    if (!imageFile) {
      onShowToast("Selecciona una imagen primero.", "error");
      return;
    }

    setAnalyzingImg(true);

    try {
      const formData = new FormData();
      formData.append("file", imageFile);

      const result = await apiRequest(
        "/api/ai/analyze-image?include_annotated=true",
        {
          method: "POST",
          body: formData,
          isFormData: true,
        }
      );

      setImgResult(result);

      onShowToast(
        "Imagen analizada (" +
          result.num_personas +
          " personas detectadas).",
        "success"
      );
    } catch (error) {
      onShowToast(error.message || "Error analizando imagen.", "error");
    } finally {
      setAnalyzingImg(false);
    }
  };

  const handleAnalyzeVideo = async (e) => {
    e.preventDefault();

    setAnalyzingVid(true);

    try {
      const formData = new FormData();

      if (videoFile) {
        formData.append("file", videoFile);
      } else if (videoPath.trim()) {
        formData.append("video_path", videoPath.trim());
      }

      formData.append("sample_rate", String(sampleRate));

      const result = await apiRequest("/api/ai/analyze-video", {
        method: "POST",
        body: formData,
        isFormData: true,
      });

      setVidResult(result);
      onShowToast(result.resumen || "Video procesado.", "success");
    } catch (error) {
      onShowToast(error.message || "Error analizando video.", "error");
    } finally {
      setAnalyzingVid(false);
    }
  };

  const knifeSignal = liveResult?.senales_riesgo?.find((signal) => {
    const type = (signal.tipo || "").toLowerCase();
    const details = (signal.detalles || "").toLowerCase();

    return (
      type.includes("arma") ||
      type.includes("cuchillo") ||
      details.includes("cuchillo") ||
      details.includes("knife")
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Detección IA
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Detección de personas y armas mediante inteligencia artificial.
        </p>
      </div>

      <div
        className={
          "rounded-2xl border-2 p-5 space-y-4 " +
          (knifeDetected
            ? "border-red-500 bg-red-50"
            : "border-slate-200 bg-white")
        }
      >
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Camera className="w-5 h-5" />
            </div>

            <div>
              <h2 className="text-base font-bold text-slate-900">
                Cámara en tiempo real
              </h2>
              <p className="text-xs text-slate-500">
                Análisis automático mediante YOLO
              </p>
            </div>
          </div>

          <div
            className={
              "px-3 py-1.5 rounded-full text-xs font-bold " +
              (knifeDetected
                ? "bg-red-600 text-white animate-pulse"
                : cameraRunning
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-slate-100 text-slate-600")
            }
          >
            {knifeDetected
              ? "¡ARMA DETECTADA!"
              : cameraRunning
                ? "CÁMARA ACTIVA"
                : "CÁMARA APAGADA"}
          </div>
        </div>

        {knifeDetected && (
          <div className="p-4 rounded-xl bg-red-600 text-white flex items-center gap-3">
            <AlertTriangle className="w-8 h-8 shrink-0 animate-pulse" />
            <div>
              <div className="font-black text-lg">
                ¡ALERTA DE SEGURIDAD!
              </div>
              <div className="text-sm">
                Posible cuchillo detectado. Alarma sonora activada.
              </div>
            </div>
            <Volume2 className="w-6 h-6 ml-auto shrink-0" />
          </div>
        )}

        <div className="relative overflow-hidden rounded-xl bg-slate-950 min-h-64 flex items-center justify-center">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className={
              "w-full max-h-[480px] object-contain " +
              (cameraRunning ? "block" : "hidden")
            }
          />

          {!cameraRunning && (
            <div className="text-center text-slate-400 p-8">
              <CameraOff className="w-12 h-12 mx-auto mb-3 opacity-60" />
              <p className="text-sm font-semibold">
                La cámara está apagada
              </p>
              <p className="text-xs mt-1">
                Presiona el botón para iniciar la detección.
              </p>
            </div>
          )}

          {cameraRunning && liveResult?.imagen_anotada_b64 && (
            <img
              src={
                "data:image/jpeg;base64," +
                liveResult.imagen_anotada_b64
              }
              alt="Resultado de detección IA"
              className="absolute inset-0 w-full h-full object-contain pointer-events-none"
            />
          )}
        </div>

        <canvas ref={canvasRef} className="hidden" />

        {cameraError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            <strong>Error:</strong> {cameraError}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          {!cameraRunning ? (
            <button
              onClick={startCamera}
              className="flex-1 min-w-40 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-2"
            >
              <Camera className="w-5 h-5" />
              Encender cámara y detección
            </button>
          ) : (
            <button
              onClick={stopCamera}
              className="flex-1 min-w-40 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2"
            >
              <CameraOff className="w-5 h-5" />
              Apagar cámara
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs text-slate-500">
              Estado del análisis
            </div>
            <div className="text-sm font-bold text-slate-900 mt-1">
              {analyzingLive
                ? "Procesando..."
                : cameraRunning
                  ? "En espera"
                  : "Detenido"}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs text-slate-500">Resultado</div>
            <div
              className={
                "text-sm font-bold mt-1 " +
                (knifeDetected ? "text-red-600" : "text-emerald-700")
              }
            >
              {knifeDetected
                ? "Posible cuchillo"
                : liveResult
                  ? "Sin arma detectada"
                  : "Sin análisis"}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 col-span-2 md:col-span-1">
            <div className="text-xs text-slate-500">
              Confianza de detección
            </div>
            <div className="text-sm font-bold text-slate-900 mt-1">
              {knifeSignal
                ? (knifeSignal.confianza * 100).toFixed(0) + "%"
                : "—"}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium">
              Dispositivo / Motores
            </div>
            <div className="text-sm font-bold text-slate-900">
              {status
                ? status.device.toUpperCase() +
                  " · YOLO " +
                  (status.yolo_disponible ? "OK" : "OFF") +
                  " · MediaPipe " +
                  (status.mediapipe_disponible ? "OK" : "OFF")
                : "Cargando..."}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500 font-medium">
            Cámaras con IA en vivo
          </div>
          <div className="text-lg font-bold text-slate-900 mt-1">
            {status?.camaras_con_analisis_activo?.length ?? 0} activas
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500 font-medium">
            Precisión operativa
          </div>
          <div className="text-lg font-bold text-slate-900 mt-1">
            {metrics?.operational_precision !== null &&
            metrics?.operational_precision !== undefined
              ? (metrics.operational_precision * 100).toFixed(1) + "%"
              : "Sin incidentes evaluados aún"}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">
              Analizar Imagen
            </h2>
          </div>

          <form onSubmit={handleAnalyzeImage} className="space-y-3">
            <label className="block border-2 border-dashed border-slate-200 hover:border-blue-400 rounded-xl p-4 text-center cursor-pointer">
              <Upload className="w-5 h-5 text-slate-400 mx-auto mb-1" />
              <span className="text-xs text-slate-600 font-medium">
                {imageFile
                  ? imageFile.name
                  : "Haz clic para seleccionar imagen (.jpg, .png)"}
              </span>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.bmp,.webp"
                onChange={(e) =>
                  setImageFile(e.target.files?.[0] || null)
                }
                className="hidden"
              />
            </label>

            <button
              type="submit"
              disabled={analyzingImg}
              className="w-full py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-xl flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {analyzingImg && (
                <Loader2 className="w-4 h-4 animate-spin" />
              )}
              {analyzingImg
                ? "Analizando..."
                : "Ejecutar inferencia en imagen"}
            </button>
          </form>

          {imgResult && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 font-semibold">
                  Personas: {imgResult.num_personas}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 font-semibold">
                  Latencia: {imgResult.latencia_ms} ms
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-semibold">
                  Señales: {imgResult.senales_riesgo?.length || 0}
                </span>
              </div>

              {imgResult.imagen_anotada_b64 && (
                <img
                  src={
                    "data:image/jpeg;base64," +
                    imgResult.imagen_anotada_b64
                  }
                  alt="Resultado anotado"
                  className="w-full rounded-xl border border-slate-200 max-h-72 object-contain bg-slate-950"
                />
              )}

              {imgResult.senales_riesgo?.map((signal, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <div>
                    <div className="font-bold text-amber-900">
                      {signal.tipo} (
                      {(signal.confianza * 100).toFixed(0)}%)
                    </div>
                    <div className="text-amber-800">
                      {signal.detalles}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Film className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">
              Analizar Video MP4
            </h2>
          </div>

          <form onSubmit={handleAnalyzeVideo} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Subir archivo de video (opcional)
              </label>
              <input
                type="file"
                accept=".mp4,.avi,.mov,.mkv"
                onChange={(e) =>
                  setVideoFile(e.target.files?.[0] || null)
                }
                className="w-full text-xs text-slate-600"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  O ruta en servidor
                </label>
                <input
                  type="text"
                  value={videoPath}
                  onChange={(e) => setVideoPath(e.target.value)}
                  disabled={Boolean(videoFile)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Muestreo (1/N)
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={sampleRate}
                  onChange={(e) => setSampleRate(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={analyzingVid}
              className="w-full py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-xl flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {analyzingVid && (
                <Loader2 className="w-4 h-4 animate-spin" />
              )}
              {analyzingVid
                ? "Procesando video..."
                : "Analizar secuencia de video"}
            </button>
          </form>

          {vidResult && (
            <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-semibold text-slate-900">
                  {vidResult.resumen}
                </div>
                <div className="text-slate-500 mt-1">
                  Archivo: {vidResult.archivo} · Máx. personas:{" "}
                  {vidResult.max_personas_detectadas}
                </div>
              </div>

              {vidResult.incidentes_identificados?.map((event, idx) => (
                <div
                  key={idx}
                  className="p-2 rounded-lg bg-amber-50 border border-amber-200"
                >
                  <span className="font-bold">
                    [{event.segundo}s] {event.tipo}
                  </span>{" "}
                  · {event.detalles}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <h2 className="text-base font-bold text-slate-900 mb-4">
          Catálogo de Detectores e Interfaces
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {models.map((model, idx) => (
            <div
              key={idx}
              className="p-4 rounded-xl border border-slate-200 bg-slate-50/50"
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-xs font-bold text-slate-900">
                  {model.nombre}
                </span>
                <span
                  className={
                    "px-2 py-0.5 text-[10px] font-bold rounded-full " +
                    (model.estado === "OPERATIVO"
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-amber-100 text-amber-800")
                  }
                >
                  {model.estado}
                </span>
              </div>

              <div className="text-[11px] font-medium text-blue-700 mb-1">
                {model.tarea}
              </div>
              <p className="text-xs text-slate-600">
                {model.descripcion}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
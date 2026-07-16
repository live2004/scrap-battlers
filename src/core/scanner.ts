import { BrowserMultiFormatReader } from "@zxing/browser";

export interface ScannerSession {
  stop: () => void;
}

export async function startScanner(video: HTMLVideoElement, onValue: (value: string) => void, onError: (message: string) => void): Promise<ScannerSession> {
  const reader = new BrowserMultiFormatReader();
  let settled = false;
  try {
    const controls = await reader.decodeFromConstraints(
      { audio: false, video: { facingMode: { ideal: "environment" } } },
      video,
      (result) => {
        if (result && !settled) {
          settled = true;
          controls.stop();
          onValue(result.getText());
        }
      },
    );
    return {
      stop: () => {
        settled = true;
        controls.stop();
        video.srcObject instanceof MediaStream && video.srcObject.getTracks().forEach((track) => track.stop());
      },
    };
  } catch (error) {
    const message = error instanceof DOMException && error.name === "NotAllowedError"
      ? "カメラ権限が拒否されました。下の手入力を利用できます。"
      : "カメラを開始できませんでした。手入力を利用してください。";
    onError(message);
    throw error;
  }
}

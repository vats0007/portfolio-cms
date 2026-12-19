import { problem } from "./media.mjs";
const api = "/api/admin/media";

export function upload(file, report, crop) {
  return new Promise((resolve, reject) => {
    const error = problem(file.type, file.size);
    if (error) return reject(new Error(error));
    const xhr = new XMLHttpRequest();
    xhr.open("POST", api + "?name=" + encodeURIComponent(file.name));
    if (crop) xhr.setRequestHeader("x-media-crop", JSON.stringify(crop));
    xhr.responseType = "json";
    xhr.upload.onprogress = e => report(Math.floor(e.loaded / file.size * 100));
    xhr.onerror = () => reject(new Error("Connection interrupted."));
    xhr.onload = () => xhr.status === 201 ? resolve(xhr.response.path) :
      reject(new Error(xhr.response?.error || "Upload failed. Check your session and file size."));
    xhr.send(file);
  });
}

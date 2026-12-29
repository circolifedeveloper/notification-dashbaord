import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { MAX_IMAGE_BYTES, uploadImage } from "../api/upload.js";
import { formatDateTime } from "../utils/format.js";
import { mediaExpiry } from "../utils/whatsappCsv.js";
import Icon from "./Icon.jsx";

// WhatsApp image headers accept JPEG and PNG only.
const TYPES = ["image/jpeg", "image/png"];

/** Picks the header image sent with a campaign. `value` is an https URL or "". */
export default function WhatsAppImageField({ value, onChange, onUploadingChange, optional = false, allowUpload = true }) {
    const inputRef = useRef(null);
    const [progress, setProgress] = useState(null);
    const [fileName, setFileName] = useState("");
    const uploading = progress !== null;
    const expiry = mediaExpiry(value);
    const noun = allowUpload ? "image" : "media file";

    const pick = async (file) => {
        if (inputRef.current) inputRef.current.value = "";
        if (!file || uploading) return;
        if (!TYPES.includes(file.type)) {
            toast.error("WhatsApp accepts JPG or PNG images only");
            return;
        }
        if (file.size > MAX_IMAGE_BYTES) {
            toast.error("Image must be 5 MB or smaller");
            return;
        }
        setProgress(0);
        onUploadingChange?.(true);
        try {
            const image = await uploadImage(file, setProgress);
            setFileName(image.fileName);
            onChange(image.url);
            toast.success("Image uploaded");
        } catch (error) {
            toast.error(`${error.message}. You can paste a public image link instead.`);
        } finally {
            setProgress(null);
            onUploadingChange?.(false);
        }
    };

    return (
        <div>
            <label className="label" htmlFor="campaign-media">
                {allowUpload ? "Header image" : "Header media link"}
                {optional ? " (optional)" : ""}
            </label>
            {allowUpload ? (
                <input
                    ref={inputRef}
                    id="campaign-media-file"
                    type="file"
                    accept={TYPES.join(",")}
                    className="hidden"
                    onChange={(event) => pick(event.target.files?.[0])}
                />
            ) : null}
            {fileName && value ? (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-3">
                    <p className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">{fileName}</p>
                    <button id="campaign-media" type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={() => inputRef.current?.click()} disabled={uploading}>
                        {uploading ? `Uploading ${progress}%` : "Replace"}
                    </button>
                    <button
                        type="button"
                        className="btn-secondary px-3 py-1.5 text-xs text-rose-600"
                        disabled={uploading}
                        onClick={() => {
                            setFileName("");
                            onChange("");
                        }}
                    >
                        <Icon name="trash" className="h-3.5 w-3.5" />
                        Remove
                    </button>
                </div>
            ) : (
                <div className="space-y-2">
                    {allowUpload ? (
                        <button
                            type="button"
                            disabled={uploading}
                            onClick={() => inputRef.current?.click()}
                            onDragOver={(event) => event.preventDefault()}
                            onDrop={(event) => {
                                event.preventDefault();
                                pick(event.dataTransfer.files?.[0]);
                            }}
                            className="flex w-full cursor-pointer flex-col items-center rounded-lg border-2 border-dashed border-slate-300 px-6 py-6 text-center transition hover:border-brand-400 hover:bg-slate-50"
                        >
                            <span className="text-sm font-medium text-slate-800">{uploading ? `Uploading... ${progress}%` : "Click or drag an image here"}</span>
                            <span className="text-xs text-slate-500">JPG or PNG, up to 5 MB. The full image is sent without cropping.</span>
                        </button>
                    ) : null}
                    <input
                        id="campaign-media"
                        type="url"
                        className="input"
                        maxLength={2000}
                        value={value}
                        disabled={uploading}
                        onChange={(event) => onChange(event.target.value.trim())}
                        placeholder={allowUpload ? "Or paste a public image link (https://...)" : "https://..."}
                    />
                </div>
            )}
            <p className="mt-2 text-xs text-slate-500">
                {optional ? `Every CSV row has its own ${noun} link. ` : `This ${noun} goes to every recipient. `}
                {expiry ? `Uploaded image links expire, so this campaign must be approved and sent before ${formatDateTime(new Date(expiry.getTime() - 3600000))}.` : ""}
            </p>
        </div>
    );
}

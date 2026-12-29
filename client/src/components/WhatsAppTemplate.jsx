import { useState } from "react";

export default function WhatsAppTemplate({ template, compact = false }) {
    const [failedImage, setFailedImage] = useState("");
    const body = template?.body || "Refresh WhatsApp data to load the message that was sent.";
    const buttons = Array.isArray(template?.buttons) ? template.buttons : [];
    const media = typeof template?.headerMediaUrl === "string" ? template.headerMediaUrl : "";
    const isImage = template?.headerType === "IMAGE";
    const image = isImage && /^https:\/\//i.test(media) && failedImage !== media ? media : "";

    return (
        <div className={compact ? "preview-light mx-auto w-full max-w-[280px]" : "preview-light mx-auto w-full max-w-[320px]"}>
            <div className="overflow-hidden rounded-[1.7rem] border border-slate-200/80 bg-white shadow-[0_18px_40px_-24px_rgba(68,31,63,0.45)]">
                <div className="flex items-center gap-2.5 bg-gradient-to-r from-brand-700 to-brand-500 px-3 py-2.5 text-white">
                    <div className="grid h-8 w-8 place-items-center rounded-full bg-white/20 text-xs font-semibold">C</div>
                    <div className="min-w-0">
                        <p className="truncate text-sm font-medium">Circolife</p>
                        <p className="text-[10px] text-white/75">Template preview</p>
                    </div>
                </div>
                <div
                    className="bg-[#efeae2] p-3"
                    style={{
                        backgroundImage: "radial-gradient(rgba(68,31,63,0.06) 0.8px, transparent 0.8px)",
                        backgroundSize: "14px 14px",
                    }}
                >
                    <div className="overflow-hidden rounded-lg rounded-tl-sm bg-white shadow-sm">
                        {image ? (
                            <img src={image} alt="Header" className="max-h-80 w-full bg-slate-100 object-contain" onError={() => setFailedImage(media)} />
                        ) : isImage ? (
                            <div className="grid aspect-[2/1] w-full place-items-center bg-slate-100 px-3 text-center text-xs text-slate-500">
                                {media ? "Image could not be loaded" : "Image header"}
                            </div>
                        ) : null}
                        {template?.headerText ? <p className="px-3 pt-3 text-sm font-semibold text-slate-900">{template.headerText}</p> : null}
                        <p className="px-3 py-2 text-[13px] leading-relaxed break-words whitespace-pre-line text-slate-800">{body}</p>
                        {template?.footer ? <p className="px-3 pb-2 text-[11px] text-slate-400">{template.footer}</p> : null}
                        {buttons.length > 0 && (
                            <div className="border-t border-slate-100">
                                {buttons.map((button, index) => (
                                    <div key={`${index}-${button.type}`} className="border-b border-slate-100 px-3 py-2 text-center last:border-b-0">
                                        <p className="text-sm font-medium text-[#027eb5]">{button.title || "Button"}</p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
            {template?.name ? <p className="mt-2 truncate text-center text-[11px] text-slate-500">{template.name}</p> : null}
        </div>
    );
}

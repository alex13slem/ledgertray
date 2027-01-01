import type { MetadataRoute } from "next";
import { APP_URL, BRAND_NAME } from "@/config/brand";

type ManifestWithShareTarget = MetadataRoute.Manifest & {
  share_target?: {
    action: string;
    method: "POST";
    enctype: "multipart/form-data";
    params: {
      title?: string;
      text?: string;
      files?: Array<{ name: string; accept: string[] }>;
    };
  };
};

export default function manifest(): ManifestWithShareTarget {
  const usesAppSubdomain = /^https?:\/\/app\./i.test(APP_URL);
  const appStart = usesAppSubdomain ? "/" : "/app";
  return {
    name: `${BRAND_NAME} — Receipt & Invoice Ledger`,
    short_name: BRAND_NAME,
    description:
      "Snap receipts, share directly from your phone, or forward via email and Telegram. Keep everything organized in your Google Drive and Sheets.",
    id: appStart,
    scope: "/",
    start_url: appStart,
    display: "standalone",
    background_color: "#F1F3F2",
    theme_color: "#163A70",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    share_target: {
      action: "/api/share-target",
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        title: "title",
        text: "text",
        files: [
          {
            name: "receipt",
            accept: [
              "image/jpeg",
              "image/png",
              "image/webp",
              "image/heic",
              "image/heif",
              "application/pdf",
            ],
          },
        ],
      },
    },
  };
}

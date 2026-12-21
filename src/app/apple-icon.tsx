import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#14532D",
          color: "#FFFFFF",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            fontSize: 78,
            fontWeight: 800,
            letterSpacing: "-0.06em",
            lineHeight: 1,
          }}
        >
          YB
        </div>
        <div
          style={{
            fontSize: 18,
            fontWeight: 600,
            marginTop: 8,
            color: "#BBF7D0",
            letterSpacing: "0.08em",
          }}
        >
          YÖRÜKHAN
        </div>
      </div>
    ),
    { ...size }
  );
}

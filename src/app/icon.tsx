import { ImageResponse } from "next/og";

export const size = {
  width: 512,
  height: 512,
};
export const contentType = "image/png";

export default function Icon() {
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
          borderRadius: "108px",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            fontSize: 210,
            fontWeight: 800,
            letterSpacing: "-0.06em",
            lineHeight: 1,
          }}
        >
          YB
        </div>
        <div
          style={{
            fontSize: 44,
            fontWeight: 600,
            marginTop: 18,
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

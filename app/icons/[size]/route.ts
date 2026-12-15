import { ImageResponse } from "next/og";
import { createElement } from "react";
import { TruckingMark } from "@/components/layout/TruckingMark";

// Render the same inline mark at build time. No image files or external artwork.
const sizes = [180, 192, 512];
export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => sizes.map((size) => ({ size: size + ".png" }));

export async function GET(_request: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  const side = sizes.find((n) => n + ".png" === size);
  if (!side) return new Response(null, { status: 404 });
  const style = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#1757d6",
    width: side,
    height: side,
  };
  const mark = createElement(TruckingMark, { size: Math.round(side * 0.65), fill: "#ffffff" });
  return new ImageResponse(createElement("div", { style }, mark), { width: side, height: side });
}

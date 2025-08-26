// SvgParser.jsx
import React, { useState } from "react";
import ParsedDesign from "./ParsedDesign";

/**
 * SVG parser with custom transform-matrix math.
 * - Handles translate/scale/rotate/matrix/skew
 * - Composes parent transforms
 * - Produces an array of objects: { type: 'image'|'text', ... }
 */

const id = (() => {
  let i = 0;
  return (pref = "") => `${pref || "id"}-${++i}`;
})();

const parseStyleString = (s = "") =>
  s
    .split(";")
    .map((kv) => kv.trim())
    .filter(Boolean)
    .reduce((acc, kv) => {
      const [k, v] = kv.split(":").map((x) => x && x.trim());
      if (!k) return acc;
      const key = k.replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      acc[key] = v;
      return acc;
    }, {});

// 3x3 matrix helpers. Representation: [[a, c, e],[b, d, f],[0,0,1]]
const identityMatrix = () => [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

const mul3 = (A, B) => {
  const R = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      let s = 0;
      for (let k = 0; k < 3; k++) s += A[i][k] * B[k][j];
      R[i][j] = s;
    }
  }
  return R;
};

const applyMatToPoint = (M, x = 0, y = 0) => {
  const a = M[0][0],
    c = M[0][1],
    e = M[0][2];
  const b = M[1][0],
    d = M[1][1],
    f = M[1][2];
  return {
    x: a * x + c * y + e,
    y: b * x + d * y + f,
  };
};

const matrixFromTranslate = (tx = 0, ty = 0) => [
  [1, 0, tx],
  [0, 1, ty],
  [0, 0, 1],
];
const matrixFromScale = (sx = 1, sy = 1) => [
  [sx, 0, 0],
  [0, sy, 0],
  [0, 0, 1],
];
const matrixFromRotate = (deg = 0) => {
  const r = (deg * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  return [
    [cos, -sin, 0],
    [sin, cos, 0],
    [0, 0, 1],
  ];
};
const matrixFromSkewX = (deg = 0) => {
  const r = (deg * Math.PI) / 180;
  return [
    [1, Math.tan(r), 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
};
const matrixFromSkewY = (deg = 0) => {
  const r = (deg * Math.PI) / 180;
  return [
    [1, 0, 0],
    [Math.tan(r), 1, 0],
    [0, 0, 1],
  ];
};
const matrixFromMatrixFn = (a, b, c, d, e, f) => [
  [a, c, e],
  [b, d, f],
  [0, 0, 1],
];

// parse transform string like "translate(10 20) scale(.5) rotate(-30)" into a combined matrix
const parseTransformToMatrix = (transformStr = "") => {
  if (!transformStr) return identityMatrix();
  const re = /(\w+)\s*\(([^)]*)\)/g;
  let match;
  // element-local matrix: transforms applied left-to-right => M_total = M_n * ... * M_1
  let result = identityMatrix();
  while ((match = re.exec(transformStr))) {
    const fn = match[1];
    const rawArgs = match[2].trim();
    if (!rawArgs && fn.toLowerCase() !== "matrix") continue;
    const args = rawArgs
      .replace(/,/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .map((v) => parseFloat(v));
    let Mfn = identityMatrix();
    switch (fn) {
      case "translate": {
        const tx = Number.isFinite(args[0]) ? args[0] : 0;
        const ty = Number.isFinite(args[1]) ? args[1] : 0;
        Mfn = matrixFromTranslate(tx, ty);
        break;
      }
      case "scale": {
        const sx = Number.isFinite(args[0]) ? args[0] : 1;
        const sy = Number.isFinite(args[1]) ? args[1] : sx;
        Mfn = matrixFromScale(sx, sy);
        break;
      }
      case "rotate": {
        if (args.length === 1) {
          Mfn = matrixFromRotate(args[0]);
        } else if (args.length === 3) {
          const a = args[0],
            cx = args[1] || 0,
            cy = args[2] || 0;
          // T(cx,cy) * R(a) * T(-cx,-cy)
          Mfn = mul3(
            mul3(matrixFromTranslate(cx, cy), matrixFromRotate(a)),
            matrixFromTranslate(-cx, -cy)
          );
        }
        break;
      }
      case "skewX":
        Mfn = matrixFromSkewX(args[0] || 0);
        break;
      case "skewY":
        Mfn = matrixFromSkewY(args[0] || 0);
        break;
      case "matrix":
        if (args.length >= 6) {
          Mfn = matrixFromMatrixFn(...args.slice(0, 6));
        }
        break;
      default:
        // unknown transform - ignore
        break;
    }
    // result = Mfn * result (left-to-right composition)
    result = mul3(Mfn, result);
  }
  return result;
};

const getHref = (node) =>
  node.getAttribute("href") ||
  node.getAttribute("xlink:href") ||
  node.getAttributeNS?.("http://www.w3.org/1999/xlink", "href") ||
  "";

/** compute an approximate scaleX/scaleY from a transform matrix */
const computeScaleFromMatrix = (M) => {
  const a = M[0][0],
    c = M[0][1];
  const b = M[1][0],
    d = M[1][1];

  const scaleX = Math.hypot(a, b); // column 1 vector length
  const scaleY = Math.hypot(c, d); // column 2 vector length

  const rotation = Math.atan2(b, a) * (180 / Math.PI);

  return { scaleX, scaleY, rotation };
};

export default function SvgParser() {
  const [svgInput, setSvgInput] = useState("");
  const [parsed, setParsed] = useState(null);

  const handleFile = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    if (!f.type.includes("svg") && !f.name.endsWith(".svg")) {
      alert("Please upload an .svg file");
      return;
    }
    const r = new FileReader();
    r.onload = () => setSvgInput(String(r.result));
    r.readAsText(f);
  };

  const parseSvg = () => {
    if (!svgInput || !svgInput.trim()) {
      alert("Paste or upload SVG first");
      return;
    }
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(svgInput, "image/svg+xml");
      const svgEl = doc.documentElement;
      if (!svgEl || svgEl.nodeName.toLowerCase() !== "svg") {
        throw new Error("No <svg> root found");
      }

      const results = [];

      const walk = (node, parentMatrix = identityMatrix()) => {
        if (node.nodeType !== 1) return;
        const name = node.tagName.toLowerCase();
        const localTransformStr = node.getAttribute("transform") || "";
        const localMatrix = parseTransformToMatrix(localTransformStr);
        const combined = mul3(parentMatrix, localMatrix);

        if (name === "image") {
          const href = getHref(node);
          const xAttr = parseFloat(node.getAttribute("x") || 0) || 0;
          const yAttr = parseFloat(node.getAttribute("y") || 0) || 0;
          const widthAttr = parseFloat(node.getAttribute("width") || 0) || 0;
          const heightAttr = parseFloat(node.getAttribute("height") || 0) || 0;

          // Apply transform to the base position (0,0) since image has no x,y attrs in your SVG
          const pt = applyMatToPoint(combined, xAttr, yAttr);
          const { scaleX, scaleY, rotation } = computeScaleFromMatrix(combined);

          results.push({
            id: id("image"),
            type: "image",
            src: href,
            original: {
              x: xAttr,
              y: yAttr,
              width: widthAttr,
              height: heightAttr,
              transform: localTransformStr,
            },
            x: pt.x,
            y: pt.y,
            width: widthAttr * Math.abs(scaleX),
            height: heightAttr * Math.abs(scaleY),
            scaleX,
            scaleY,
            rotation,
            matrix: combined,
          });
        } else if (name === "text") {
          const styleObj = parseStyleString(node.getAttribute("style") || "");
          const fontSizeAttr =
            node.getAttribute("font-size") || styleObj.fontSize || null;
          const fontFamilyRaw =
            node.getAttribute("font-family") || styleObj.fontFamily || null;
          let fontWeight =
            node.getAttribute("font-weight") || styleObj.fontWeight || "normal";

          if (!node.getAttribute("font-weight") && fontFamilyRaw) {
            const lowerName = fontFamilyRaw.toLowerCase();
            if (lowerName.includes("bold")) fontWeight = "700";
            else if (lowerName.includes("medium")) fontWeight = "500";
            else if (lowerName.includes("light")) fontWeight = "300";
          }

          let fontFamily = fontFamilyRaw
            ? fontFamilyRaw.replace(/[-\s]?(bold|medium|light|regular)$/i, "")
            : null;
          const fill =
            node.getAttribute("fill") ||
            styleObj.fill ||
            node.style?.fill ||
            null;
          const textAnchor =
            node.getAttribute("text-anchor") || styleObj.textAnchor || "start";

          let fontSize = null;
          if (fontSizeAttr) {
            const m = String(fontSizeAttr).match(/-?\d+(\.\d+)?/);
            if (m) fontSize = parseFloat(m[0]);
          }

          const fragments = [];
          const children = Array.from(node.childNodes || []);

          // Get base x,y from attributes (usually 0 for transform-positioned text)
          const baseX = parseFloat(node.getAttribute("x") || 0) || 0;
          const baseY = parseFloat(node.getAttribute("y") || 0) || 0;

          // Apply transform to get the actual position
          const basePosition = applyMatToPoint(combined, baseX, baseY);

          children.forEach((child) => {
            if (child.nodeType === 3) {
              const textContent = child.textContent.trim();
              if (textContent) {
                fragments.push({
                  text: textContent,
                  x: basePosition.x,
                  y: basePosition.y,
                  originalX: baseX,
                  originalY: baseY,
                  attributes: Object.fromEntries(
                    Array.from(node.attributes || []).map((a) => [
                      a.name,
                      a.value,
                    ])
                  ),
                });
              }
            } else if (
              child.nodeType === 1 &&
              child.tagName.toLowerCase() === "tspan"
            ) {
              const fragText = (child.textContent || "").trim();
              if (fragText) {
                const tspanX = child.getAttribute("x");
                const tspanY = child.getAttribute("y");

                let finalX, finalY;

                if (tspanX !== null) {
                  // tspan has its own x position - it's absolute, add to transform position
                  finalX = basePosition.x + parseFloat(tspanX);
                } else {
                  finalX = basePosition.x;
                }

                if (tspanY !== null) {
                  finalY = basePosition.y + parseFloat(tspanY);
                } else {
                  finalY = basePosition.y;
                }

                fragments.push({
                  text: fragText,
                  x: finalX,
                  y: finalY,
                  originalX: parseFloat(tspanX || 0),
                  originalY: parseFloat(tspanY || 0),
                  attributes: Object.fromEntries(
                    Array.from(child.attributes || []).map((a) => [
                      a.name,
                      a.value,
                    ])
                  ),
                });
              }
            }
          });

          if (fragments.length === 0) {
            const textContent = (node.textContent || "").trim();
            if (textContent) {
              fragments.push({
                text: textContent,
                x: basePosition.x,
                y: basePosition.y,
                originalX: baseX,
                originalY: baseY,
                attributes: Object.fromEntries(
                  Array.from(node.attributes || []).map((a) => [
                    a.name,
                    a.value,
                  ])
                ),
              });
            }
          }

          const { scaleX, scaleY, rotation } = computeScaleFromMatrix(combined);

          if (fragments.length > 0) {
            results.push({
              id: id("text"),
              type: "text",
              content: fragments.map((f) => f.text).join(""),
              fragments,
              original: {
                transform: localTransformStr,
                attributes: Object.fromEntries(
                  Array.from(node.attributes || []).map((a) => [
                    a.name,
                    a.value,
                  ])
                ),
              },
              fontSize,
              scaledFontSize: fontSize,
              fontFamily,
              fontWeight,
              fill,
              textAnchor,
              scaleX,
              scaleY,
              rotation,
              matrix: combined,
            });
          }
        }

        Array.from(node.children || []).forEach((child) =>
          walk(child, combined)
        );
      };

      walk(svgEl, identityMatrix());
      setParsed(results);
    } catch (err) {
      console.error(err);
      alert("Failed to parse SVG: " + (err && err.message));
    }
  };
  return (
    <div style={{ fontFamily: "system-ui, Arial", padding: 16 }}>
      <h3>SVG parser</h3>

      <div style={{ marginBottom: 8 }}>
        <textarea
          value={svgInput}
          onChange={(e) => setSvgInput(e.target.value)}
          placeholder="Paste SVG markup here..."
          rows={10}
          style={{ width: "100%", fontFamily: "monospace", fontSize: 13 }}
        />
      </div>

      <div style={{ marginBottom: 12 }}>
        <input type="file" accept=".svg,image/svg+xml" onChange={handleFile} />
        <button
          onClick={parseSvg}
          style={{ marginLeft: 12, padding: "6px 12px", cursor: "pointer" }}
        >
          Parse SVG
        </button>
      </div>

      <div>
        <h4>Parsed result (array)</h4>
        <div
          style={{
            background: "#333",
            color: "#f8f8f8",
            padding: 12,
            borderRadius: 6,
            maxHeight: 400,
            overflow: "auto",
          }}
        >
          <pre style={{ whiteSpace: "pre-wrap" }}>
            {parsed ? JSON.stringify(parsed, null, 2) : "No parsed data yet"}
          </pre>
        </div>
        <ParsedDesign parsedData={parsed || []} />
      </div>
    </div>
  );
}

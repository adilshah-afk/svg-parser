import React from "react";

const ParsedDesign = ({ parsedData }) => {
  if (!parsedData) return null;

  const { width, height, background, images, texts } = parsedData;

  return (
    <svg
      width={width}
      height={height}
      style={{ backgroundColor: background }}
      xmlns="http://www.w3.org/2000/svg"
      xmlnsXlink="http://www.w3.org/1999/xlink"
    >
      {images.map((img) => (
        <image
          key={img.id}
          xlinkHref={img.src}
          x={img.x}
          y={img.y}
          width={img.width}
          height={img.height}
          transform={
            img.rotation
              ? `rotate(${img.rotation} ${img.x + img.width / 2} ${
                  img.y + img.height / 2
                })`
              : ""
          }
        />
      ))}
      {texts.map((text) => (
        <text
          key={text.id}
          x={text.x}
          y={text.y}
          fontSize={text.fontSize}
          fontFamily={text.fontFamily}
          fontWeight={text.fontWeight}
          fill={text.fill}
          textAnchor={text.textAnchor}
          transform={
            text.rotation ? `rotate(${text.rotation} ${text.x} ${text.y})` : ""
          }
        >
          {text.content}
        </text>
      ))}
    </svg>
  );
};

export default ParsedDesign;

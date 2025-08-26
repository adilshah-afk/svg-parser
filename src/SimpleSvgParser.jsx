import React, { useState } from "react";
import ParsedDesign from "./ParsedDesign"; // your component to display parsed data

const SimpleSvgParser = () => {
  const [svgInput, setSvgInput] = useState("");
  const [parsedSvg, setParsedSvg] = useState(null); // hold svg object {width, height, background, images, texts}
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleFileUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith(".svg")) {
      alert("Please select an SVG file");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      setSvgInput(e.target?.result || "");
      setParsedSvg(null); // reset previous parse results on new file
      setError(null);
    };
    reader.readAsText(file);
  };

  const parseSvg = async () => {
    if (!svgInput.trim()) {
      alert("Please provide SVG content first");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("http://localhost:3000/api/parse-svg", {
        method: "POST",
        headers: {
          "Content-Type": "text/plain",
        },
        body: svgInput,
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || "Failed to parse SVG");
      }

      const data = await res.json();
      setParsedSvg(data.svg); // <-- updated here
    } catch (err) {
      setError(err.message);
      setParsedSvg(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-8 max-w-3xl mx-auto bg-white rounded-lg shadow-md">
      <h1 className="text-3xl font-semibold mb-8 text-red-700 text-center">
        Simple SVG Parser
      </h1>

      <input
        type="file"
        accept=".svg"
        onChange={handleFileUpload}
        className="block w-full mb-6 p-3 border border-gray-300 rounded-md
               cursor-pointer text-gray-700
               file:mr-4 file:py-2 file:px-4 file:border-0 file:bg-red-700 file:text-white
               file:rounded-md file:font-semibold
               file:hover:bg-red-900 transition"
      />

      <button
        onClick={parseSvg}
        disabled={loading}
        className={`w-full flex items-center justify-center gap-3 py-3 rounded-md font-medium
      bg-red-700 text-white
      hover:bg-red-900
      disabled:bg-red-600 disabled:cursor-not-allowed
      transition`}
      >
        {loading && (
          <svg
            className="animate-spin h-5 w-5 text-white"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            ></circle>
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
            ></path>
          </svg>
        )}
        {loading ? "Parsing..." : "Parse SVG"}
      </button>

      {error && (
        <p className="mt-5 text-center text-red-600 font-semibold">{error}</p>
      )}

      <div className="mt-10">
        {/* Pass the entire svg parsed object */}
        {parsedSvg && <ParsedDesign parsedData={parsedSvg} />}
      </div>
    </div>
  );
};

export default SimpleSvgParser;

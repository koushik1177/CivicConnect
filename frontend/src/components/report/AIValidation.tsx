"use client";

import { useState } from "react";
import { UploadCloud, CheckCircle2, AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import API_URL from "@/config/api";
import { getCookieValue } from "@/lib/api";

interface AIValidationProps {
  category: string;
  onValidationSuccess: (file: File, data: ValidationData) => void;
  onValidationFail: () => void;
}

export interface ValidationData {
  valid: boolean;
  uncertain?: boolean;
  reviewStatus?: string;
  priority?: string;
  title?: string;
  description?: string;
  explanation?: string;
  category: string;
  confidence: number | null;
  objects_detected: string[];
  imageHash?: string | null;
  message: string;
}

export default function AIValidation({ category, onValidationSuccess, onValidationFail }: AIValidationProps) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "validating" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [validationData, setValidationData] = useState<ValidationData | null>(null);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];

      if (selectedFile.size > 5 * 1024 * 1024) {
        setErrorMsg("❌ File too large. Max 5MB allowed.");
        setStatus("error");
        return;
      }

      onValidationFail();
      setValidationData(null);
      if (preview) URL.revokeObjectURL(preview);
      setFile(selectedFile);
      setPreview(URL.createObjectURL(selectedFile));
      validateImage(selectedFile);
    }
  };

  const validateImage = async (selectedFile: File) => {
    if (!category) {
      setStatus("error");
      setErrorMsg("❌ Please select a category first.");
      onValidationFail();
      return;
    }

    setStatus("validating");

    try {
      const formData = new FormData();
      formData.append("image", selectedFile);
      formData.append("category", category);

      const csrfToken = getCookieValue("csrf_token");

      const response = await fetch(
        `${API_URL}/api/issues/validate`,
        {
          method: "POST",
          headers: csrfToken ? { "X-CSRF-Token": csrfToken } : undefined,
          credentials: "include",
          body: formData, // DO NOT set content-type manually
        }
      );

      const data = await response.json().catch(() => ({
        message: `Validation request failed with status ${response.status}`,
      }));

      setValidationData(data);

      if (response.ok && data.valid && !data.uncertain) {
        setStatus("success");
        onValidationSuccess(selectedFile, data);
      } else if (response.ok && data.uncertain) {
        setStatus("error");
        setErrorMsg(
          data.explanation ||
            data.message ||
            "AI confidence is insufficient. You can try another photo or continue for manual review."
        );
      } else {
        setStatus("error");
        setErrorMsg(data.explanation || data.message || "Validation failed");
        onValidationFail();
      }
    } catch (error: any) {
      console.log("Validation Error:", error.response?.data || error.message);

      setStatus("error");
      setErrorMsg("❌ Cannot reach validation server");
      onValidationFail();
    }
  };

  const handleReset = () => {
    if (preview) URL.revokeObjectURL(preview);
    onValidationFail();
    setPreview(null);
    setFile(null);
    setStatus("idle");
    setErrorMsg("");
    setValidationData(null);
  };

  return (
    <div className="w-full">
      {!preview ? (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative glass border-2 border-dashed border-slate-300 rounded-2xl p-10 flex flex-col items-center justify-center text-center cursor-pointer hover:border-primary/50 hover:bg-primary/5 transition-all duration-300 group"
        >
          <input
            type="file"
            accept="image/*"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            onChange={handleUpload}
          />

          <motion.div
            className="bg-primary/10 p-4 rounded-full text-primary mb-4 shadow-sm group-hover:scale-110 group-hover:bg-primary/20 transition-all duration-300"
            whileHover={{ scale: 1.1 }}
          >
            <UploadCloud size={32} />
          </motion.div>

          <h3 className="text-lg font-bold text-slate-800">
            Upload Image Proof
          </h3>

          <p className="text-sm font-medium text-slate-500 mt-1 max-w-xs">
            AI will verify the image matches your selected category
          </p>

          <p className="text-xs text-slate-400 mt-2">
            Max 5MB • JPG, PNG supported
          </p>
        </motion.div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="relative w-full h-48 rounded-2xl overflow-hidden glass shadow-md border border-slate-200">
            <img
              src={preview}
              alt="Upload preview"
              className="w-full h-full object-cover"
            />

            <AnimatePresence>
              {status === "validating" && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm flex flex-col items-center justify-center text-white"
                >
                  <Loader2 size={40} className="animate-spin mb-3 text-blue-400" />
                  <p className="font-bold">Validating Image...</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {status === "success" && validationData && (
            <div className="p-3 rounded-xl bg-green-50 border border-green-200 text-sm text-green-800 space-y-1">
              <p className="font-bold">
                ✅ {validationData.explanation || validationData.message}
              </p>
              {typeof validationData.confidence === "number" && (
                <p className="text-xs text-green-700">
                  AI Advisory Confidence: {Math.round(validationData.confidence * 100)}% (Suggested: {validationData.category}, {validationData.priority} priority)
                </p>
              )}
            </div>
          )}

          {status === "error" && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm space-y-2">
              <p className="text-amber-800 font-semibold">{errorMsg}</p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100"
                >
                  Try Another Image
                </button>
                {(validationData?.reviewStatus === "manual_review" ||
                  validationData?.reviewStatus === "uncertain" ||
                  validationData?.uncertain) &&
                  file && (
                    <button
                      type="button"
                      className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700"
                      onClick={() => onValidationSuccess(file, validationData!)}
                    >
                      Continue for Manual Review
                    </button>
                  )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

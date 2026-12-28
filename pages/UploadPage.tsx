import React, { useState, useEffect } from 'react';
import { UploadCloud, FileText, X, Check, Loader2 } from 'lucide-react';
import { db, DocumentItem } from '../services/dbService';
import { summarizeNotes } from '../services/geminiService';

const UploadPage: React.FC = () => {
  const [isDragging, setIsDragging] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [docLibrary, setDocLibrary] = useState<DocumentItem[]>([]);

  useEffect(() => {
    // Load current documents in database
    setDocLibrary(db.getDocuments());
  }, []);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) {
      setFiles(prev => [...prev, ...Array.from(e.dataTransfer.files)]);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
        setFiles(prev => [...prev, ...Array.from(e.target.files)]);
    }
  };

  const handleUpload = async () => {
    if (files.length === 0) return;
    setUploading(true);
    setErrorMessage(null);
    const failedFiles: string[] = [];
    let lastError = '';
    
    try {
        let addedCount = 0;
        for (const file of files) {
            if (file.size > 15 * 1024 * 1024) {
                failedFiles.push(`${file.name} (exceeds 15 MB)`);
                continue;
            }

            let processedText = "";
            let fileDataUrl = "";
            let summaryText = "";

            try {
                if (file.type.startsWith('image/') || file.type === 'application/pdf') {
                    const base64 = await new Promise<string>((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onload = () => resolve(reader.result as string);
                        reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
                        reader.readAsDataURL(file);
                    });
                    fileDataUrl = base64;
                    const attachment = {
                        name: file.name,
                        mimeType: file.type,
                        data: base64,
                    };
                    processedText = await summarizeNotes(
                        `Extract the core concepts, definitions, and study notes from this uploaded file named "${file.name}" in clear structured English.`,
                        attachment
                    );
                    summaryText = processedText;
                } else if (file.type === "text/plain" || file.type === "text/markdown" || file.name.endsWith('.md') || file.name.endsWith('.txt')) {
                    const content = await new Promise<string>((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onload = () => resolve(reader.result as string);
                        reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
                        reader.readAsText(file);
                    });
                    processedText = content;
                    summaryText = await summarizeNotes(content);
                } else {
                    failedFiles.push(`${file.name} (unsupported format — use PDF, PNG, JPG, TXT, or MD)`);
                    continue;
                }

                db.addDocument({
                    id: `doc-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
                    name: file.name,
                    mimeType: file.type || "text/plain",
                    data: fileDataUrl,
                    textContext: processedText,
                    summary: summaryText,
                    uploadedAt: new Date().toISOString()
                });
                addedCount++;
            } catch (fileErr) {
                console.error(`Error processing ${file.name}:`, fileErr);
                lastError = fileErr instanceof Error && fileErr.message ? fileErr.message : '';
                failedFiles.push(file.name);
            }
        }
        
        // Refresh List
        setDocLibrary(db.getDocuments());
        if (failedFiles.length > 0) {
            setErrorMessage(
                `Could not process ${failedFiles.join(', ')}.${lastError ? ` ${lastError}` : ''}`
            );
        }
        if (addedCount > 0) {
            setSuccess(true);
            setTimeout(() => setSuccess(false), 3000);
            if (failedFiles.length === 0) {
                setFiles([]);
            }
        }
    } catch (err) {
        console.error("Error processing notes:", err);
        setErrorMessage(err instanceof Error && err.message ? err.message : 'Failed to process files.');
    } finally {
        setUploading(false);
    }
  };

  const handleDeleteDoc = (id: string) => {
    db.deleteDocument(id);
    setDocLibrary(db.getDocuments());
  };

  return (
    <div className="max-w-4xl mx-auto py-8 space-y-12 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Upload Lecture Notes</h1>
        <p className="text-gray-500">Supported formats: PDF, Text, Markdown, JPG, PNG (Max 15MB)</p>
      </div>

      {errorMessage && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-2xl flex items-center justify-between gap-2">
          <span>{errorMessage}</span>
          <button onClick={() => setErrorMessage(null)} className="text-red-500 hover:text-red-700 shrink-0" aria-label="Dismiss error">
            <X size={16} />
          </button>
        </div>
      )}

      <div 
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`border-2 border-dashed rounded-3xl p-12 text-center transition-all ${
            isDragging 
                ? 'border-indigo-500 bg-indigo-50' 
                : 'border-gray-200 bg-gray-50 hover:bg-gray-100'
        }`}
      >
        <div className="w-16 h-16 bg-white rounded-full shadow-sm flex items-center justify-center mx-auto mb-6">
            <UploadCloud className="text-indigo-600" size={32} />
        </div>
        <h3 className="text-lg font-semibold text-gray-900 mb-2">Drag & drop files here</h3>
        <p className="text-gray-500 mb-6">or</p>
        <label className="inline-block">
            <input type="file" multiple className="hidden" onChange={handleFileInput} accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,.txt,.md" />
            <span className="px-6 py-3 bg-indigo-600 text-white rounded-xl cursor-pointer hover:bg-indigo-700 transition-colors font-medium">
                Browse Files
            </span>
        </label>
      </div>

      {files.length > 0 && (
          <div className="space-y-3">
            {files.map((file, idx) => (
                <div key={idx} className="flex items-center justify-between p-4 bg-white border border-gray-100 rounded-xl shadow-sm">
                    <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-indigo-50 rounded-lg flex items-center justify-center text-indigo-600">
                            <FileText size={20} />
                        </div>
                        <div>
                            <p className="font-medium text-gray-900 text-sm">{file.name}</p>
                            <p className="text-xs text-gray-500">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                        </div>
                    </div>
                    <button 
                        onClick={() => setFiles(prev => prev.filter((_, i) => i !== idx))}
                        className="text-gray-400 hover:text-red-500"
                    >
                        <X size={20} />
                    </button>
                </div>
            ))}

            <button 
                onClick={handleUpload}
                disabled={uploading}
                className={`w-full py-4 mt-4 rounded-xl font-bold text-white transition-all flex items-center justify-center gap-2 ${
                    uploading ? 'bg-indigo-400' : success ? 'bg-green-500' : 'bg-gray-900 hover:bg-gray-800'
                }`}
            >
                {uploading ? (
                    <>
                        <Loader2 className="animate-spin" size={18} />
                        <span>Processing & Indexing...</span>
                    </>
                ) : success ? (
                    <><Check /> Uploaded Successfully!</>
                ) : (
                    <>Process Files with AI</>
                )}
            </button>
          </div>
      )}

      {/* Processed Documents Library */}
      <div className="space-y-6">
          <h2 className="text-xl font-bold text-gray-900">Processed Documents Library</h2>
          {docLibrary.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {docLibrary.map(doc => (
                      <div key={doc.id} className="p-5 bg-white border border-gray-200 rounded-2xl shadow-sm flex flex-col justify-between hover:border-indigo-100 hover:shadow-md transition-all group relative">
                          <div>
                              <div className="flex items-center justify-between mb-3">
                                  <span className="text-[10px] font-bold uppercase text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-full">
                                      Active Context
                                  </span>
                                  <button 
                                      onClick={() => handleDeleteDoc(doc.id)}
                                      className="text-gray-400 hover:text-red-500 p-1 rounded transition-colors"
                                      title="Delete Document"
                                  >
                                      <X size={16} />
                                  </button>
                              </div>
                              <h3 className="font-semibold text-gray-800 leading-tight mb-2 flex items-center gap-2">
                                  <FileText className="text-indigo-500 shrink-0" size={18} />
                                  <span className="truncate">{doc.name}</span>
                              </h3>
                              <div className="text-xs text-gray-600 mt-2 line-clamp-3 leading-relaxed">
                                  {doc.summary}
                              </div>
                          </div>
                          <div className="text-[10px] text-gray-400 mt-4 border-t border-gray-50 pt-2 flex justify-between">
                              <span>{doc.mimeType}</span>
                              <span>Uploaded {new Date(doc.uploadedAt).toLocaleDateString()}</span>
                          </div>
                      </div>
                  ))}
              </div>
          ) : (
              <div className="text-center py-12 bg-gray-50 border border-dashed border-gray-200 rounded-3xl text-gray-400 text-sm">
                  Your document library is empty. Upload lecture notes, syllabus materials, or slide decks to make them study-ready! 📚
              </div>
          )}
      </div>
    </div>
  );
};

export default UploadPage;
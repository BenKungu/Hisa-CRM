/**
 * Save an Excel blob: uses the browser's "Save as" picker when available
 * (same behaviour as the ABSA policies export), otherwise a normal download.
 */
export const saveExcel = async (blob: Blob, fileName: string) => {
  const fallback = () => {
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  if ('showSaveFilePicker' in window) {
    try {
      const handle = await (window as any).showSaveFilePicker({
        suggestedName: fileName,
        types: [{
          description: 'Excel File',
          accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] },
        }],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
    } catch (err: any) {
      if (err.name !== 'AbortError' && err.name !== 'SecurityError') fallback();
    }
  } else {
    fallback();
  }
};

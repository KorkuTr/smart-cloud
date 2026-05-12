export const classifyFile = (file) => {
  const type = file.type;

  if (type.startsWith("image/")) return "Images/";
  if (type === "application/pdf") return "Documents/";
  if (type.startsWith("video/")) return "Videos/";
  if (type.includes("json")) return "Data/";

  return "Others/";
};
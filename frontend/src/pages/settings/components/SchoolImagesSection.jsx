import { useRef, useState } from "react";
import { Box, Paper, Stack, Typography, Button, CircularProgress } from "@mui/material";
import { useSnackbar } from "notistack";
import { useQueryClient } from "@tanstack/react-query";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import UploadOutlinedIcon from "@mui/icons-material/UploadOutlined";
import DeleteOutlineOutlinedIcon from "@mui/icons-material/DeleteOutlineOutlined";
import schoolApi from "../../../api/schoolApi";
import useSchoolProfile, { SCHOOL_PROFILE_KEY } from "../../../hooks/useSchoolProfile";
import { clearSchoolProfileCache } from "../../../utils/schoolAssets";

const MAX_BYTES = 380 * 1024;

const bytesOf = (dataUrl) => Math.floor(((dataUrl.length - dataUrl.indexOf(",") - 1) * 3) / 4);

// Shrinks a picked image so it fits the server limit (PNG first, JPEG as a fallback).
const prepareImage = (file, maxW, maxH) =>
  new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return reject(new Error("Choose a PNG, JPEG or WebP image"));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const k = Math.min(1, maxW / img.naturalWidth, maxH / img.naturalHeight);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let out = canvas.toDataURL("image/png");
      if (bytesOf(out) > MAX_BYTES) {
        ctx.globalCompositeOperation = "destination-over";
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        out = canvas.toDataURL("image/jpeg", 0.85);
      }
      bytesOf(out) > MAX_BYTES ? reject(new Error("Image is too large; pick a smaller one")) : resolve(out);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read that image"));
    };
    img.src = url;
  });

const ImageSlot = ({ title, hint, value, busy, maxW, maxH, onSave }) => {
  const inputRef = useRef(null);
  const { enqueueSnackbar } = useSnackbar();

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      await onSave(await prepareImage(file, maxW, maxH));
    } catch (err) {
      enqueueSnackbar(err.message || "Upload failed", { variant: "error" });
    }
  };

  return (
    <Stack spacing={1.25} sx={{ flex: 1, minWidth: 0 }}>
      <Box>
        <Typography sx={{ fontWeight: 700, fontSize: "0.9rem" }}>{title}</Typography>
        <Typography variant="caption" color="text.secondary">{hint}</Typography>
      </Box>
      <Box
        sx={{
          height: 120,
          border: "1px dashed",
          borderColor: "divider",
          borderRadius: 2,
          display: "grid",
          placeItems: "center",
          bgcolor: "#fff",
          overflow: "hidden",
        }}
      >
        {value ? (
          <Box component="img" src={value} alt={title} sx={{ maxWidth: "90%", maxHeight: "90%", objectFit: "contain" }} />
        ) : (
          <ImageOutlinedIcon sx={{ color: "text.disabled", fontSize: 40 }} />
        )}
      </Box>
      <Stack direction="row" spacing={1}>
        <Button
          size="small"
          variant="outlined"
          disabled={busy}
          startIcon={busy ? <CircularProgress size={14} /> : <UploadOutlinedIcon />}
          onClick={() => inputRef.current?.click()}
        >
          {value ? "Replace" : "Upload"}
        </Button>
        {value && (
          <Button size="small" color="error" disabled={busy} startIcon={<DeleteOutlineOutlinedIcon />} onClick={() => onSave("")}>
            Remove
          </Button>
        )}
        <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={pick} />
      </Stack>
    </Stack>
  );
};

const SchoolImagesSection = () => {
  const { school } = useSchoolProfile();
  const { enqueueSnackbar } = useSnackbar();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState("");

  const save = (field) => async (dataUrl) => {
    setBusy(field);
    try {
      await schoolApi.updateImages({ [field]: dataUrl });
      clearSchoolProfileCache();
      await queryClient.invalidateQueries({ queryKey: SCHOOL_PROFILE_KEY });
      enqueueSnackbar(dataUrl ? "Saved" : "Removed", { variant: "success" });
    } catch (err) {
      enqueueSnackbar(err.response?.data?.message || err.message || "Could not save the image", { variant: "error" });
    } finally {
      setBusy("");
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, borderRadius: 3, mb: 3 }}>
      <Typography sx={{ fontWeight: 800, fontSize: "1.05rem" }}>School logo &amp; principal signature</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Shown in the app header and printed on result slips, admit cards and reports for your school.
      </Typography>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={3}>
        <ImageSlot
          title="School logo"
          hint="Square works best. PNG, JPEG or WebP."
          value={school?.logo}
          busy={busy === "logo"}
          maxW={512}
          maxH={512}
          onSave={save("logo")}
        />
        <ImageSlot
          title="Principal signature"
          hint="Dark ink on a transparent or white background."
          value={school?.principalSignature}
          busy={busy === "principalSignature"}
          maxW={600}
          maxH={240}
          onSave={save("principalSignature")}
        />
      </Stack>
    </Paper>
  );
};

export default SchoolImagesSection;

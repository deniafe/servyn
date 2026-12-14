"use client";
import Image from "next/image";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface ImageZoomDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  src: string | null;
  alt: string;
}

/** Full-resolution lightbox for the active gallery photo (U24). */
export function ImageZoomDialog({ open, onOpenChange, src, alt }: ImageZoomDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl rounded-[22px] border border-line bg-surface p-4 shadow-modal sm:p-6">
        <DialogHeader>
          <DialogTitle className="sr-only">{alt}</DialogTitle>
          <DialogDescription className="sr-only">
            Expanded product photo — close to return to the gallery.
          </DialogDescription>
        </DialogHeader>
        {src ? (
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[16px] border border-line bg-surface-2">
            <Image src={src} alt={alt} fill unoptimized className="object-contain" sizes="90vw" />
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-mut">No photo to zoom.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

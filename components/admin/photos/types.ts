import type { ActionResult } from "@/app/admin/(console)/galleries/actions";
import type { PhotoField } from "@/lib/admin/overrides";

export type { ActionResult, PhotoField };

export type PhotoValues = { alt: string; caption: string | null; place: string | null; year: string | null };

/** A photo as the admin grid and inspector see it. */
export type ManagedPhoto = {
  id: string;
  src: string;
  width: number;
  height: number;
  blurDataURL: string;
  alt: string;
  caption?: string;
  place?: string;
  year?: string;
  /** Catalogue label ("AD·14"); galleries show their running number instead. */
  label?: string;
  hidden: boolean;
  edited: PhotoField[];
  /** Lightroom's values, for "Revert to Lightroom". Absent for read-only photos. */
  base?: PhotoValues;
  /** Repo frames: shown, not editable here. */
  readOnly?: boolean;
  favorites?: number;
};

/** Server actions the grid calls. Optional ones hide their buttons. */
export type PhotoActions = {
  save: (id: string, changes: Partial<Record<PhotoField, string | null>>) => Promise<ActionResult>;
  revert: (id: string, field: PhotoField) => Promise<ActionResult>;
  setHidden: (ids: string[], hidden: boolean) => Promise<ActionResult>;
  remove: (ids: string[]) => Promise<ActionResult>;
  reorder?: (ids: string[]) => Promise<ActionResult>;
  move?: (ids: string[], toId: string) => Promise<ActionResult>;
  makeCover?: (id: string | null) => Promise<ActionResult>;
  finalizeUpload?: (blob: { url: string; pathname: string }) => Promise<ActionResult>;
};

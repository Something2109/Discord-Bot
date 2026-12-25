import fs from "node:fs";
import path from "node:path";

/** A file name only, no folder, with an extension Discord shows as an image. */
const NAME = /^[^\\/:*?"<>|,.][^\\/:*?"<>|,]{0,59}\.(png|jpe?g|gif|webp)$/i;
/** Under the upload limit of a server without boost. */
const MAX_SIZE = 8 * 1024 * 1024;

/** The first bytes of each kind of image, a renamed file of another kind is refused. */
const SIGNATURES: { [extension: string]: (content: Buffer) => boolean } = {
  png: (content) => content.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  jpg: (content) => content.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
  gif: (content) => /^GIF8[79]a/.test(content.subarray(0, 6).toString("latin1")),
  webp: (content) =>
    content.subarray(0, 4).toString("latin1") === "RIFF" && content.subarray(8, 12).toString("latin1") === "WEBP",
};

function isImage(name: string, content: Buffer) {
  const extension = path.extname(name).slice(1).toLowerCase().replace("jpeg", "jpg");
  return SIGNATURES[extension]?.(content) ?? false;
}

/**
 * The images the replies can be sent with, the files of one folder
 * shared by every guild.
 */
class ImageStore {
  constructor(readonly folder: string) {}

  list(): string[] {
    if (!fs.existsSync(this.folder)) return [];
    return fs
      .readdirSync(this.folder, { withFileTypes: true })
      .filter((entry) => entry.isFile() && NAME.test(entry.name))
      .map((entry) => entry.name)
      .sort();
  }

  /** The path of the image, undefined if there is none of that name. */
  path(name: string): string | undefined {
    const file = path.resolve(this.folder, name);
    return NAME.test(name) && fs.existsSync(file) ? file : undefined;
  }

  /** @returns Why the image cannot be saved, if so. */
  add(name: string, content: Buffer): string | undefined {
    if (!NAME.test(name)) {
      return "The name must end in .png, .jpg, .gif or .webp, without / or comma, at most 64 characters";
    }
    if (content.length === 0 || content.length > MAX_SIZE) return "The image must be 8 MB at most";
    if (!isImage(name, content)) return `The file is not a ${path.extname(name).slice(1)} image`;
    if (this.path(name)) return `There is already an image named ${name}`;

    fs.mkdirSync(this.folder, { recursive: true });
    fs.writeFileSync(path.join(this.folder, name), content);
  }

  /** @returns False if there is no image of that name. */
  remove(name: string): boolean {
    const file = this.path(name);
    if (file) fs.rmSync(file);
    return file !== undefined;
  }
}

const images = new ImageStore("images");

export { ImageStore, images };

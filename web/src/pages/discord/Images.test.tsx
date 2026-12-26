import { answer, button, clear, click, drawIn, fakeBot, field, settle, text } from "../../testing";
import assert from "node:assert/strict";
import { Images } from "./Images";

describe("Images", () => {
  afterEach(clear);

  /** Choose a file, as the browser does: a page cannot set one. */
  const choose = (name: string) => {
    const file = new File(["x"], name);
    Object.defineProperty(field("Image to upload"), "files", { value: [file], configurable: true });
    return file;
  };

  it("shows each image, or why it cannot", async () => {
    const image = async (name: string) => {
      if (name === "gone.png") throw new Error("There is no such image");
      return new Blob(["x"]);
    };
    await drawIn({ image }, <Images images={["shown.png", "gone.png"]} />);
    await settle();
    assert.match(document.querySelector<HTMLImageElement>("img[alt='shown.png']")!.src, /^blob:/);
    assert.match(text(), /Cannot show gone\.png: There is no such image/);
  });

  it("says when there is no image, and when no file is chosen", async () => {
    await drawIn({}, <Images images={[]} />);
    assert.match(text(), /No image\./);
    await click(button("Upload"));
    assert.match(text(), /Choose a file first/);
  });

  it("uploads the chosen file, once at a time", async () => {
    const files: File[] = [];
    let done = (_reply: string) => {};
    const upload = (file: File) => (files.push(file), new Promise<string>((resolve) => (done = resolve)));
    await drawIn({ upload }, <Images images={[]} />);
    const file = choose("new.png");
    await click(button("Upload"));
    assert.equal(button("Uploading").disabled, true);
    done("Added new.png");
    await settle();
    assert.deepEqual(files, [file]);
    assert.equal(button("Upload").disabled, false);
    assert.match(text(), /Added new\.png/);
  });

  it("shows why an upload is refused, and takes another", async () => {
    const upload = async () => {
      throw new Error("The image must be 8 MB at most");
    };
    await drawIn({ upload }, <Images images={[]} />);
    choose("big.png");
    await click(button("Upload"));
    assert.match(text(), /8 MB at most/);
    assert.equal(button("Upload").disabled, false);
  });

  it("deletes an image only after a yes, and loads a new one of its name", async () => {
    const { sent, run } = fakeBot();
    const loaded: string[] = [];
    const image = async (name: string) => (loaded.push(name), new Blob(["x"]));
    await drawIn({ run, image }, <Images images={["old.png"]} />);
    const asked = answer(false);
    await click(button("Delete"));
    assert.deepEqual(asked, ["Delete old.png? Every server loses it."]);
    assert.deepEqual(sent, []);
    answer(true);
    await click(button("Delete"));
    assert.deepEqual(sent, [["image delete", "old.png"]]);

    await drawIn({ run, image }, <Images images={[]} />);
    await drawIn({ run, image }, <Images images={["old.png"]} />);
    assert.deepEqual(loaded, ["old.png", "old.png"]);
  });
});

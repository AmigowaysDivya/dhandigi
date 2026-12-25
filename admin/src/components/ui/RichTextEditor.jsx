import { CKEditor } from "@ckeditor/ckeditor5-react";
import {
  ClassicEditor,
  Essentials,
  Paragraph,
  Heading,
  Font,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Alignment,
  List,
  Link,
  Code,
  CodeBlock
} from "ckeditor5";

import "ckeditor5/ckeditor5.css";

const editorConfig = {
  licenseKey: "GPL",

  plugins: [
    Essentials,
    Paragraph,
    Heading,
    Font,
    Bold,
    Italic,
    Underline,
    Strikethrough,
    Alignment,
    List,
    Link,
    Code,
    CodeBlock
  ],

  toolbar: {
    items: [
      "undo",
      "redo",
      "|",
      "heading",
      "|",
      "fontFamily",
      "fontSize",
      "fontColor",
      "fontBackgroundColor",
      "|",
      "bold",
      "italic",
      "underline",
      "strikethrough",
      "code",
      "|",
      "alignment",
      "|",
      "bulletedList",
      "numberedList",
      "|",
      "link",
      "codeBlock"
    ],
    shouldNotGroupWhenFull: true,
  },

  fontFamily: {
    options: [
      "default",
      "Arial",
      "Courier New",
      "Georgia",
      "Tahoma",
      "Times New Roman",
      "Verdana",
    ],
  },

  fontSize: {
    options: [8, 10, 12, 14, 16, 18, 20, 24, 28, 32],
  },

  link: {
    addTargetToExternalLinks: true,
    defaultProtocol: "https://",
  },

    codeBlock: {
    languages: [
      { language: "plaintext", label: "Plain text" },
      { language: "javascript", label: "JavaScript" },
      { language: "jsx", label: "JSX" },
      { language: "html", label: "HTML" },
      { language: "css", label: "CSS" },
      { language: "json", label: "JSON" },
    ],
  },
};

export default function RichTextEditor({
  value,
  onChange,
  placeholder = "Enter content...",
}) {
  return (
    <div className="rich-text-editor w-full" style={{ width: "100%" }}>
      {/* <style>{`
        .rich-text-editor {
          width: 100% !important;
        }
        .rich-text-editor .ck-editor {
          width: 100% !important;
        }
        .rich-text-editor .ck-toolbar {
          width: 100% !important;
          flex-wrap: wrap !important;
        }
        .rich-text-editor .ck-content {
          min-height: 120px;
        }
      `}</style> */}

      <CKEditor
        editor={ClassicEditor}
        data={value || ""}
        config={{
          ...editorConfig,
          placeholder,
        }}
        onChange={(event, editor) => {
          onChange(editor.getData());
        }}
      />
    </div>
  );
}
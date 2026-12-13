import fs from "node:fs";
fs.rmSync("public/books.json", { force: true });
let icons =
  "book-open library shuffle search settings-2 heart house flame sprout x arrow-up-right check moon bookmark history sliders-horizontal chevron-down".split(
    " ",
  );
fs.writeFileSync(
  "public/icons.svg",
  '<svg xmlns="http://www.w3.org/2000/svg">' +
    icons
      .map(
        (i) =>
          '<symbol id="' +
          i +
          '" viewBox="0 0 24 24">' +
          fs
            .readFileSync(
              "node_modules/lucide-static/icons/" + i + ".svg",
              "utf8",
            )
            .split(/<svg[^>]+>/)[1]
            .split("</svg>")[0] +
          "</symbol>",
      )
      .join("") +
    "</svg>",
);
fs.copyFileSync("node_modules/lucide-static/LICENSE", "public/lucide.txt");

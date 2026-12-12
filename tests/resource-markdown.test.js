import assert from "node:assert/strict";
import test from "node:test";
import { ResourceLibrary } from "../extension/application/resource-library.js";
import { Resource } from "../extension/domain/resource.js";
import { ResourceAddress } from "../extension/domain/resource-address.js";

function libraryFor(rootId, input) {
  const root = new Resource(input);
  return new ResourceLibrary({ transact: (_, read) => read({
    headers: () => [{ rootId, header: root.header() }], get: () => root.snapshot(),
  }) });
}

test("standalone Markdown retains the numbered priority title, multiline body and every attachment", async () => {
  const library = libraryFor("102", {
    kind: "annotation", data: { title: "[P1] 状态间距", body: "第一行\n第二行 [102.2]" },
    relations: [
      { kind: "owns", localId: "1", resource: { kind: "image", data: { name: "图片", mimeType: "image/png", content: "YQ==" } } },
      { kind: "owns", localId: "2", resource: { kind: "file", data: { name: "日志.txt", mimeType: "text/plain", content: "YQ==" } } },
    ],
  });
  const md = await library.format(new ResourceAddress("102"), "http://localhost");
  assert.deepEqual(md.match(/^#+ .+$/gm), ["## [102] [P1] 状态间距"]);
  assert.ok(md.includes("**Feedback:** 第一行\n第二行 [102.2]"));
  assert.ok(md.includes("[图片](http://localhost/api/v1/library/resources/102.1.png)"));
  assert.ok(md.includes("[日志.txt](http://localhost/api/v1/library/resources/102.2.txt)"));
});

test("page and individual exports keep child titles, target fields and nested annotations", async () => {
  const library = libraryFor("164", {
    kind: "page-feedback", data: { url: "https://example.org" }, relations: [
      { kind: "owns", localId: "2", resource: { kind: "annotation", data: { body: "第一个问题" } } },
      { kind: "owns", localId: "3", resource: {
        kind: "annotation", data: { title: "计算样式", priority: "P2", body: "第二个问题" }, relations: [
          { kind: "owns", localId: "1", resource: { kind: "react-component", data: { name: "OrderRow" } } },
          { kind: "annotates", target: ResourceAddress.parse("164.3.1") },
          { kind: "owns", localId: "2", resource: { kind: "annotation", data: { title: "复核", body: "检查默认值" } } },
        ],
      } },
    ],
  });
  const page = await library.format(ResourceAddress.parse("164"));
  const child = await library.format(ResourceAddress.parse("164.3"));
  assert.ok(page.includes("第一个问题"));
  assert.ok(!child.includes("第一个问题"));
  for (const md of [page, child]) {
    for (const part of ["[164.3] P2 计算样式", "**React:** OrderRow", "第二个问题", "[164.3.2] 复核", "检查默认值"]) {
      assert.ok(md.includes(part), part);
    }
  }
});

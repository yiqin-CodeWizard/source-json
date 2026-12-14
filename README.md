# Source JSON

Source JSON is a Chrome extension that turns a pasted URL or the current tab into an editable JSON source record. It keeps the original headline, uses the publisher’s English name, and removes `utm_source` tracking parameters and `#:~:text=` highlights while keeping ordinary query parameters and section anchors.

## Install

1. Download [source-json.zip](https://github.com/yiqin-CodeWizard/source-json/releases/download/v1.2.0/source-json.zip) and unzip it.
2. Open `chrome://extensions/` in Chrome and enable **Developer mode**.
3. Click **Load unpacked** and choose the extracted `source-json` folder containing `manifest.json`. Pin the extension from Chrome’s Extensions menu if you want quick access.

## Use

1. Open **Source JSON** on a page, or paste a link into **Source URL**. If pasting misses the headline, open the page in Chrome and select **Use current tab**.
2. Review the headline, publisher, and date. If you enter an English publisher name, Source JSON remembers it locally for that site. Leave **Source ID** blank if you do not have one.
3. Open **JSON preview** to check the result, then select **Copy JSON**.

The extension reads the current page or requests the URL you enter so it can extract metadata. It does not require an account or a separate server.

## 中文

Source JSON 是一款 Chrome 扩展，可将粘贴的链接或当前标签页转换为可编辑、可复制的 JSON 来源记录。它保留原文标题，使用来源的英文名称，并自动清理网址中的 `utm_source` 跟踪参数和 `#:~:text=` 文本高亮标记。

1. 下载并解压 [source-json.zip](https://github.com/yiqin-CodeWizard/source-json/releases/download/v1.2.0/source-json.zip)。在 Chrome 中打开 `chrome://extensions/`，开启「开发者模式」，点击「加载已解压的扩展程序」，选择包含 `manifest.json` 的 `source-json` 文件夹。
2. 打开扩展，读取当前页面或粘贴链接。如果直接粘贴无法提取标题，请在 Chrome 中打开原文，再点 **Use current tab**。
3. 核对标题、英文来源和日期。展开 **JSON preview** 检查结果，再点 **Copy JSON**。

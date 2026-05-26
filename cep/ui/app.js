(function () {
  var statusBox = document.getElementById("status-box");
  var promptEditor = document.getElementById("prompt-editor");
  var screenshotInput = document.getElementById("screenshot-input");
  var sendBtn = document.getElementById("send-btn");
  var inputResetBtn = document.getElementById("input-reset-btn");
  var newChatBtn = document.getElementById("new-chat-btn");
  var referencePill = document.getElementById("reference-pill");
  var toolMenuBtn = document.getElementById("tool-menu-btn");
  var toolMenu = document.getElementById("tool-menu");
  var toolUploadBtn = document.getElementById("tool-upload-btn");
  var toolFormulaBtn = document.getElementById("tool-formula-btn");
  var toolShortcutBtn = document.getElementById("tool-shortcut-btn");
  var toolSetReferenceBtn = document.getElementById("tool-set-reference-btn");
  var toolClearReferenceBtn = document.getElementById("tool-clear-reference-btn");
  var toolDiagramBtn = document.getElementById("tool-diagram-btn");
  var formulaPanel = document.getElementById("formula-panel");
  var formulaEditor = document.getElementById("formula-editor");
  var formulaStylePaperBtn = document.getElementById("formula-style-paper");
  var formulaStyleSansBtn = document.getElementById("formula-style-sans");
  var formulaStyleCompactBtn = document.getElementById("formula-style-compact");
  var formulaRenderBtn = document.getElementById("formula-render-btn");
  var formulaInsertBtn = document.getElementById("formula-insert-btn");
  var formulaCloseBtn = document.getElementById("formula-close-btn");
  var formulaPreviewEmpty = document.getElementById("formula-preview-empty");
  var formulaPreviewImage = document.getElementById("formula-preview-image");
  var shortcutPanel = document.getElementById("shortcut-panel");
  var shortcutEditor = document.getElementById("shortcut-editor");
  var shortcutQueryBtn = document.getElementById("shortcut-query-btn");
  var shortcutCloseBtn = document.getElementById("shortcut-close-btn");
  var shortcutResultEmpty = document.getElementById("shortcut-result-empty");
  var shortcutResultBody = document.getElementById("shortcut-result-body");
  var chatFeed = document.getElementById("chat-feed");
  var contextOutput = document.getElementById("context-output");
  var actionOutput = document.getElementById("action-output");
  var providerOutput = document.getElementById("provider-output");
  var errorOutput = document.getElementById("error-output");
  var attachmentStrip = document.getElementById("attachment-strip");
  var inputResetFeedbackTimer = null;

  var EXECUTABLE_ACTIONS = {
    fit_artboard_to_selection: true,
    resize_selection: true,
    align_selection: true,
    align_to_reference: true,
    distribute_selection: true,
    match_reference_size: true,
    match_reference_length: true,
    match_reference_color: true
  };

  var state = {
    selectionMetadata: {
      has_selection: true,
      items: [
        {
          id: "mock-item-1",
          typename: "PathItem",
          geometric_bounds: [120, 500, 420, 260],
          visible_bounds: [118, 504, 424, 256],
          layer_name: "Mock Layer"
        }
      ]
    },
    documentMetadata: {
      document_name: "demo.ai",
      active_artboard_index: 0,
      artboards: [{ index: 0, rect: [0, 800, 1200, 0], name: "Artboard 1" }]
    },
    referenceMetadata: {
      is_set: false,
      typename: null,
      layer_name: null,
      width: null,
      height: null,
      is_straight_line: false,
      line_length: null,
      filled: null,
      stroked: null,
      fill_color: null,
      stroke_color: null,
      stroke_width: null,
      source_document_name: null
    },
    screenshots: [],
    formulaResult: null,
    formulaStyle: "paper_serif",
    lastAction: null,
    provider: "unknown"
  };

  function setStatus(message) {
    if (statusBox) {
      statusBox.textContent = message || "";
    }
  }

  function setError(message) {
    if (errorOutput) {
      errorOutput.textContent = message || "No errors yet.";
    }
  }

  function setProvider(name) {
    state.provider = name || "unknown";
    if (providerOutput) {
      providerOutput.textContent = state.provider;
    }
  }

  function renderReferencePill() {
    var ref = state.referenceMetadata || {};
    if (!referencePill) {
      return;
    }
    if (ref.is_set) {
      referencePill.className = "reference-pill reference-pill-active";
      if (ref.is_straight_line && ref.line_length) {
        referencePill.textContent =
          "Reference: line · length " + Math.round(ref.line_length);
      } else {
        referencePill.textContent =
          "Reference: " +
          (ref.typename || "Object") +
          " · " +
          Math.round(ref.width || 0) +
          " x " +
          Math.round(ref.height || 0);
      }
      return;
    }
    referencePill.className = "reference-pill reference-pill-empty";
    referencePill.textContent = "Reference: not set";
  }

  function toggleToolMenu(forceOpen) {
    if (!toolMenu || !toolMenuBtn) {
      return;
    }
    var shouldOpen = typeof forceOpen === "boolean" ? forceOpen : toolMenu.className.indexOf("tool-menu-hidden") !== -1;
    toolMenu.className = shouldOpen ? "tool-menu" : "tool-menu tool-menu-hidden";
    toolMenuBtn.setAttribute("aria-expanded", shouldOpen ? "true" : "false");
  }

  function openFormulaPanel() {
    if (!formulaPanel) {
      return;
    }
    closeShortcutPanel();
    formulaPanel.className = "tool-panel";
    toggleToolMenu(false);
    if (formulaEditor) {
      formulaEditor.focus();
    }
  }

  function closeFormulaPanel() {
    if (!formulaPanel) {
      return;
    }
    formulaPanel.className = "tool-panel tool-panel-hidden";
  }

  function openShortcutPanel() {
    if (!shortcutPanel) {
      return;
    }
    closeFormulaPanel();
    shortcutPanel.className = "tool-panel";
    toggleToolMenu(false);
    if (shortcutEditor) {
      shortcutEditor.focus();
    }
  }

  function closeShortcutPanel() {
    if (!shortcutPanel) {
      return;
    }
    shortcutPanel.className = "tool-panel tool-panel-hidden";
  }

  function resetFormulaTool() {
    state.formulaResult = null;
    if (formulaEditor) {
      formulaEditor.value = "";
    }
    if (formulaPreviewImage) {
      formulaPreviewImage.style.display = "none";
      formulaPreviewImage.removeAttribute("src");
    }
    if (formulaPreviewEmpty) {
      formulaPreviewEmpty.style.display = "block";
      formulaPreviewEmpty.textContent = "Preview will appear here after rendering.";
    }
    if (formulaInsertBtn) {
      formulaInsertBtn.disabled = true;
    }
  }

  function renderFormulaStyleChips() {
    var mapping = {
      paper_serif: formulaStylePaperBtn,
      sans: formulaStyleSansBtn,
      compact: formulaStyleCompactBtn
    };
    var key;
    for (key in mapping) {
      if (mapping.hasOwnProperty(key) && mapping[key]) {
        mapping[key].className =
          key === state.formulaStyle
            ? "formula-style-chip formula-style-chip-active"
            : "formula-style-chip";
      }
    }
  }

  function setFormulaStyle(style) {
    state.formulaStyle = style || "paper_serif";
    renderFormulaStyleChips();
  }

  function renderFormulaPreview() {
    if (!formulaPreviewImage || !formulaPreviewEmpty) {
      return;
    }
    if (!state.formulaResult) {
      formulaPreviewImage.style.display = "none";
      formulaPreviewImage.removeAttribute("src");
      formulaPreviewEmpty.style.display = "block";
      formulaPreviewEmpty.textContent = "Preview will appear here after rendering.";
      return;
    }
    formulaPreviewImage.src = state.formulaResult.preview_data_url;
    formulaPreviewImage.style.display = "block";
    formulaPreviewEmpty.style.display = "none";
    if (formulaInsertBtn) {
      formulaInsertBtn.disabled = false;
    }
  }

  function resetShortcutTool() {
    if (shortcutEditor) {
      shortcutEditor.value = "";
    }
    if (shortcutResultBody) {
      shortcutResultBody.style.display = "none";
      shortcutResultBody.textContent = "";
    }
    if (shortcutResultEmpty) {
      shortcutResultEmpty.style.display = "block";
      shortcutResultEmpty.textContent = "Shortcut results will appear here.";
    }
  }

  function renderShortcutResult(response) {
    var parts = [];
    if (!shortcutResultBody || !shortcutResultEmpty) {
      return;
    }

    if (response.shortcut_result) {
      parts.push("RESULT");
      if (response.shortcut_result.command_name) {
        parts.push("命令： " + response.shortcut_result.command_name);
      }
      if (response.shortcut_result.keys) {
        parts.push("快捷键： " + response.shortcut_result.keys);
      }
      if (response.shortcut_result.menu_path) {
        parts.push("菜单路径： " + response.shortcut_result.menu_path);
      }
      if (response.shortcut_result.note) {
        parts.push("补充说明： " + response.shortcut_result.note);
      }
    }

    if (response.steps && response.steps.length) {
      parts.push("");
      parts.push("STEPS");
      parts.push(response.steps.join("\n"));
    } else if (response.explanation_steps && response.explanation_steps.length) {
      parts.push("");
      parts.push(response.explanation_steps.join("\n"));
    }

    shortcutResultEmpty.style.display = "none";
    shortcutResultBody.style.display = "block";
    shortcutResultBody.textContent = parts.join("\n");
  }

  function setSendingState(isSending) {
    if (!sendBtn) {
      return;
    }
    sendBtn.disabled = !!isSending;
    sendBtn.textContent = isSending ? "Thinking..." : "Send";
  }

  function setInputResetButtonState(label, active) {
    if (!inputResetBtn) {
      return;
    }
    inputResetBtn.textContent = label || "Reset input";
    inputResetBtn.className = active
      ? "ghost-button input-reset-button input-reset-button-active"
      : "ghost-button input-reset-button";
  }

  function renderContext() {
    if (contextOutput) {
      contextOutput.textContent = JSON.stringify(
        {
          selection: state.selectionMetadata,
          documentMetadata: state.documentMetadata,
          referenceMetadata: state.referenceMetadata,
          screenshots: state.screenshots
        },
        null,
        2
      );
    }
    if (actionOutput) {
      actionOutput.textContent = JSON.stringify(state.lastAction, null, 2);
    }
  }

  function clearChatEmptyState() {
    if (chatFeed && chatFeed.getAttribute("data-has-content") !== "true") {
      chatFeed.innerHTML = "";
      chatFeed.setAttribute("data-has-content", "true");
    }
  }

  function showEmptyState() {
    if (!chatFeed) {
      return;
    }
    chatFeed.setAttribute("data-has-content", "false");
    chatFeed.innerHTML =
      '<div class="empty-state">Paste a detail screenshot or upload one, type your question, and send. Illustrator context refreshes automatically when you send.</div>';
  }

  function createThumb(record, removable, index) {
    var wrapper = document.createElement("div");
    var image = document.createElement("img");
    var caption = document.createElement("div");

    wrapper.className = "thumb-card";
    image.className = "thumb-image";
    image.src = record.data;
    image.alt = record.name || "Image";
    caption.className = "thumb-caption";
    caption.textContent = record.name || "clipboard-image.png";

    wrapper.appendChild(image);
    wrapper.appendChild(caption);

    if (removable) {
      var removeBtn = document.createElement("button");
      removeBtn.className = "attachment-remove";
      removeBtn.type = "button";
      removeBtn.textContent = "x";
      removeBtn.onclick = function () {
        state.screenshots.splice(index, 1);
        renderAttachments();
        renderContext();
      };
      wrapper.appendChild(removeBtn);
    }

    return wrapper;
  }

  function renderAttachments() {
    var i;
    attachmentStrip.innerHTML = "";
    for (i = 0; i < state.screenshots.length; i += 1) {
      attachmentStrip.appendChild(createThumb(state.screenshots[i], true, i));
    }
  }

  function isExecutableAction(action) {
    return !getActionValidationError(action);
  }

  function getActionValidationError(action) {
    var alignModes = {
      left: true,
      right: true,
      top: true,
      bottom: true,
      hcenter: true,
      vcenter: true,
      center: true
    };
    var distributeModes = {
      horizontal_gap: true,
      vertical_gap: true
    };
    var matchSizeModes = {
      width: true,
      height: true,
      both: true
    };
    var colorModes = {
      fill: true,
      stroke: true,
      both: true
    };
    var mode;

    if (!action || typeof action.action_type !== "string" || !EXECUTABLE_ACTIONS[action.action_type]) {
      return "Action type is not executable.";
    }

    if (action.action_type === "align_selection" || action.action_type === "align_to_reference") {
      mode = action.params && action.params.align_mode;
      if (!mode || !alignModes[mode]) {
        return "align_mode is missing or invalid.";
      }
    }

    if (action.action_type === "distribute_selection") {
      mode = action.params && action.params.distribute_mode;
      if (!mode || !distributeModes[mode]) {
        return "distribute_mode is missing or invalid.";
      }
    }

    if (action.action_type === "match_reference_size") {
      mode = action.params && action.params.match_mode;
      if (!mode || !matchSizeModes[mode]) {
        return "match_mode is missing or invalid for size matching.";
      }
    }

    if (action.action_type === "match_reference_color") {
      mode = action.params && action.params.match_mode;
      if (!mode || !colorModes[mode]) {
        return "match_mode is missing or invalid for color matching.";
      }
    }

    return "";
  }

  function normalizeResizePercent(action) {
    var params;
    var percent;
    if (!action || !action.params) {
      return 90;
    }
    params = action.params;

    if (typeof params.scale_percent === "number") {
      percent = params.scale_percent;
    } else if (typeof params.percent === "number") {
      percent = params.percent;
    } else if (typeof params.scale_factor === "number") {
      percent = params.scale_factor <= 2 ? params.scale_factor * 100 : params.scale_factor;
    } else if (typeof params.ratio === "number") {
      percent = params.ratio <= 2 ? params.ratio * 100 : params.ratio;
    } else {
      percent = 90;
    }

    if (!isFinite(percent) || percent <= 0) {
      percent = 90;
    }

    return percent;
  }

  function buildAlignSuccessMessage(mode) {
    var labels = {
      left: "\u5de6\u5bf9\u9f50",
      right: "\u53f3\u5bf9\u9f50",
      top: "\u9876\u5bf9\u9f50",
      bottom: "\u5e95\u5bf9\u9f50",
      hcenter: "\u6c34\u5e73\u5c45\u4e2d\u5bf9\u9f50",
      vcenter: "\u5782\u76f4\u5c45\u4e2d\u5bf9\u9f50",
      center: "\u4e2d\u5fc3\u5bf9\u9f50"
    };
    return "\u5df2\u6267\u884c\uff1a\u5f53\u524d\u591a\u9009\u5bf9\u8c61\u5df2\u5b8c\u6210" + (labels[mode] || "\u5bf9\u9f50") + "\u3002";
  }

  function buildDistributeSuccessMessage(mode) {
    var labels = {
      horizontal_gap: "\u6c34\u5e73\u7b49\u95f4\u9694\u5206\u5e03",
      vertical_gap: "\u5782\u76f4\u7b49\u95f4\u9694\u5206\u5e03"
    };
    return "\u5df2\u6267\u884c\uff1a\u5f53\u524d\u591a\u9009\u5bf9\u8c61\u5df2\u5b8c\u6210" + (labels[mode] || "\u7b49\u95f4\u9694\u5206\u5e03") + "\u3002";
  }

  function buildReferenceMatchSuccessMessage(mode) {
    var labels = {
      width: "\u540c\u5bbd",
      height: "\u540c\u9ad8",
      both: "\u540c\u5c3a\u5bf8"
    };
    return "\u5df2\u6267\u884c\uff1a\u5f53\u524d\u9009\u533a\u5df2\u5339\u914d\u53c2\u8003\u5bf9\u8c61\u7684" + (labels[mode] || "\u5c3a\u5bf8") + "\u3002";
  }

  function buildReferenceLengthSuccessMessage() {
    return "\u5df2\u6267\u884c\uff1a\u5f53\u524d\u76f4\u7ebf\u5df2\u5339\u914d\u53c2\u8003\u76f4\u7ebf\u7684\u771f\u5b9e\u957f\u5ea6\u3002";
  }

  function buildReferenceColorSuccessMessage(mode) {
    var labels = {
      fill: "\u540c\u586b\u5145\u8272",
      stroke: "\u540c\u63cf\u8fb9\u8272",
      both: "\u540c\u989c\u8272"
    };
    return "\u5df2\u6267\u884c\uff1a\u5f53\u524d\u9009\u533a\u5df2\u5339\u914d\u53c2\u8003\u5bf9\u8c61\u7684" + (labels[mode] || "\u989c\u8272") + "\u3002";
  }

  function evalHostScript(script, callback) {
    if (window.__adobe_cep__ && typeof window.__adobe_cep__.evalScript === "function") {
      window.__adobe_cep__.evalScript(script, callback);
      return;
    }
    if (script.indexOf("inspectDocumentJSON") !== -1) {
      callback('{"ok":true,"data":{"document_name":"demo.ai","active_artboard_index":0,"artboards":[{"index":0,"rect":[0,800,1200,0],"name":"Artboard 1"}]},"error":null}');
      return;
    }
    if (script.indexOf("getReferenceJSON") !== -1) {
      callback('{"ok":true,"data":{"is_set":false,"typename":null,"layer_name":null,"width":null,"height":null,"is_straight_line":false,"line_length":null,"filled":null,"stroked":null,"fill_color":null,"stroke_color":null,"stroke_width":null,"source_document_name":null},"error":null}');
      return;
    }
    if (script.indexOf("setReferenceFromSelectionJSON") !== -1) {
      callback('{"ok":true,"data":{"is_set":true,"typename":"PathItem","layer_name":"Mock Layer","width":300,"height":240,"is_straight_line":false,"line_length":null,"filled":true,"stroked":true,"fill_color":{"kind":"rgb","label":"RGB(255, 0, 0)","components":[255,0,0]},"stroke_color":{"kind":"rgb","label":"RGB(0, 0, 0)","components":[0,0,0]},"stroke_width":1,"source_document_name":"demo.ai"},"error":null}');
      return;
    }
    if (script.indexOf("clearReferenceJSON") !== -1) {
      callback('{"ok":true,"data":{"is_set":false},"error":null}');
      return;
    }
    if (script.indexOf("fitArtboardToSelectionJSON") !== -1) {
      callback('{"ok":true,"data":{"success":true},"error":null}');
      return;
    }
    if (script.indexOf("placeFormulaSvgJSON") !== -1) {
      callback('{"ok":true,"data":{"success":true,"temp_file":"E:/github_project/Illustrator_helper/artifacts/formulas/ih_formula_demo.svg","output_folder":"E:/github_project/Illustrator_helper/artifacts/formulas","artboard_index":0},"error":null}');
      return;
    }
    if (script.indexOf("resizeSelectionJSON") !== -1) {
      callback('{"ok":true,"data":{"success":true,"scale_percent":90,"item_count":1},"error":null}');
      return;
    }
    if (script.indexOf("alignSelectionJSON") !== -1) {
      callback('{"ok":true,"data":{"success":true,"align_mode":"left","item_count":2},"error":null}');
      return;
    }
    if (script.indexOf("alignSelectionToReferenceJSON") !== -1) {
      callback('{"ok":true,"data":{"success":true,"align_mode":"right","item_count":2},"error":null}');
      return;
    }
    if (script.indexOf("distributeSelectionJSON") !== -1) {
      callback('{"ok":true,"data":{"success":true,"distribute_mode":"horizontal_gap","item_count":3},"error":null}');
      return;
    }
    if (script.indexOf("matchSelectionToReferenceJSON") !== -1) {
      callback('{"ok":true,"data":{"success":true,"match_mode":"both","item_count":1,"reference_width":300,"reference_height":240},"error":null}');
      return;
    }
    if (script.indexOf("matchSelectionLengthToReferenceJSON") !== -1) {
      callback('{"ok":true,"data":{"success":true,"match_mode":"line_length","item_count":1,"reference_line_length":220},"error":null}');
      return;
    }
    if (script.indexOf("matchSelectionColorToReferenceJSON") !== -1) {
      callback('{"ok":true,"data":{"success":true,"match_mode":"both","item_count":1},"error":null}');
      return;
    }
    callback('{"ok":true,"data":{"has_selection":true,"items":[{"id":"mock-item-1","typename":"PathItem","geometric_bounds":[120,500,420,260],"visible_bounds":[118,504,424,256],"layer_name":"Mock Layer"}]},"error":null}');
  }

  function parseHostResponse(raw) {
    try {
      return JSON.parse(raw);
    } catch (error) {
      setError("Could not parse host response: " + raw);
      setStatus("Host bridge returned invalid JSON.");
      return null;
    }
  }

  function escapeForEvalScript(value) {
    return JSON.stringify(String(value || ""));
  }

  function inspectSelection(onComplete) {
    evalHostScript("illustratorHelper.inspectSelectionJSON()", function (raw) {
      var parsed = parseHostResponse(raw);
      if (!parsed) {
        if (onComplete) {
          onComplete(false);
        }
        return;
      }

      if (!parsed.ok) {
        setError(parsed.error || "Host bridge failed.");
        setStatus("Illustrator returned an error while reading selection.");
        if (onComplete) {
          onComplete(false);
        }
        return;
      }

      state.selectionMetadata = parsed.data;
      renderContext();
      if (onComplete) {
        onComplete(true);
      }
    });
  }

  function inspectDocument(onComplete) {
    evalHostScript("illustratorHelper.inspectDocumentJSON()", function (raw) {
      var parsed = parseHostResponse(raw);
      if (!parsed) {
        if (onComplete) {
          onComplete(false);
        }
        return;
      }
      if (!parsed.ok) {
        setError(parsed.error || "Document inspection failed.");
        setStatus("Illustrator returned an error while reading document metadata.");
        if (onComplete) {
          onComplete(false);
        }
        return;
      }

      state.documentMetadata = parsed.data;
      renderContext();
      if (onComplete) {
        onComplete(true);
      }
    });
  }

  function inspectReference(onComplete) {
    evalHostScript("illustratorHelper.getReferenceJSON()", function (raw) {
      var parsed = parseHostResponse(raw);
      if (!parsed) {
        if (onComplete) {
          onComplete(false);
        }
        return;
      }
      if (!parsed.ok) {
        setError(parsed.error || "Reference inspection failed.");
        setStatus("Illustrator returned an error while reading reference metadata.");
        if (onComplete) {
          onComplete(false);
        }
        return;
      }

      state.referenceMetadata = parsed.data;
      renderReferencePill();
      renderContext();
      if (onComplete) {
        onComplete(true);
      }
    });
  }

  function renderFormula() {
    var xhr;
    var latex = formulaEditor ? String(formulaEditor.value || "").trim() : "";

    if (!latex) {
      setError("Please enter a LaTeX formula first.");
      setStatus("Formula input is empty.");
      return;
    }

    setError("");
    setStatus("Rendering formula...");
    if (formulaRenderBtn) {
      formulaRenderBtn.disabled = true;
      formulaRenderBtn.textContent = "Rendering...";
    }

    xhr = new XMLHttpRequest();
    xhr.open("POST", "http://127.0.0.1:8000/api/formula/render", true);
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.onreadystatechange = function () {
      var data;
      if (xhr.readyState !== 4) {
        return;
      }
      if (formulaRenderBtn) {
        formulaRenderBtn.disabled = false;
        formulaRenderBtn.textContent = "Render formula";
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        setError("Formula render failed: HTTP " + xhr.status + "\n" + xhr.responseText);
        setStatus("Formula render failed.");
        return;
      }
      try {
        data = JSON.parse(xhr.responseText);
      } catch (error) {
        setError("Could not parse formula render response: " + xhr.responseText);
        setStatus("Formula render returned invalid JSON.");
        return;
      }
      state.formulaResult = data;
      renderFormulaPreview();
      setStatus("Formula rendered.");
      addMessage("system", {
        text: "Formula rendered. You can now insert it into Illustrator as SVG."
      });
    };
    xhr.onerror = function () {
      if (formulaRenderBtn) {
        formulaRenderBtn.disabled = false;
        formulaRenderBtn.textContent = "Render formula";
      }
      setError("Could not reach formula render endpoint.");
      setStatus("Formula render request failed.");
    };
    xhr.send(JSON.stringify({ latex: latex, style: state.formulaStyle }));
  }

  function queryShortcutTool() {
    var xhr;
    var prompt = shortcutEditor ? String(shortcutEditor.value || "").trim() : "";

    if (!prompt) {
      setError("Please enter a shortcut query.");
      setStatus("Shortcut query is empty.");
      return;
    }

    setError("");
    setStatus("Looking up shortcut...");
    if (shortcutQueryBtn) {
      shortcutQueryBtn.disabled = true;
      shortcutQueryBtn.textContent = "Looking up...";
    }

    xhr = new XMLHttpRequest();
    xhr.open("POST", "http://127.0.0.1:8000/api/plan", true);
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.onreadystatechange = function () {
      var data;
      if (xhr.readyState !== 4) {
        return;
      }
      if (shortcutQueryBtn) {
        shortcutQueryBtn.disabled = false;
        shortcutQueryBtn.textContent = "Lookup shortcut";
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        setError("Shortcut lookup failed: HTTP " + xhr.status + "\n" + xhr.responseText);
        setStatus("Shortcut lookup failed.");
        return;
      }
      try {
        data = JSON.parse(xhr.responseText);
      } catch (error) {
        setError("Could not parse shortcut response: " + xhr.responseText);
        setStatus("Shortcut lookup returned invalid JSON.");
        return;
      }
      setProvider(data.provider);
      renderShortcutResult(data);
      setStatus("Shortcut lookup finished.");
    };
    xhr.onerror = function () {
      if (shortcutQueryBtn) {
        shortcutQueryBtn.disabled = false;
        shortcutQueryBtn.textContent = "Lookup shortcut";
      }
      setError("Could not reach shortcut lookup endpoint.");
      setStatus("Shortcut lookup request failed.");
    };
    xhr.send(
      JSON.stringify({
        user_prompt: prompt,
        tool_mode: "shortcut",
        selection_metadata: state.selectionMetadata,
        document_metadata: state.documentMetadata,
        reference_metadata: state.referenceMetadata,
        screenshots: []
      })
    );
  }

  function insertFormulaIntoIllustrator() {
    var script;
    var latex;
    if (!state.formulaResult || !state.formulaResult.svg) {
      setError("No rendered formula is ready to insert.");
      setStatus("Render a formula first.");
      return;
    }

    latex = state.formulaResult.latex || "formula";
    script =
      "illustratorHelper.placeFormulaSvgJSON(" +
      escapeForEvalScript(state.formulaResult.svg) +
      "," +
      escapeForEvalScript(latex) +
      ")";

    setError("");
    setStatus("Inserting formula into Illustrator...");
    if (formulaInsertBtn) {
      formulaInsertBtn.disabled = true;
      formulaInsertBtn.textContent = "Inserting...";
    }

    evalHostScript(script, function (raw) {
      var parsed = parseHostResponse(raw);
      if (formulaInsertBtn) {
        formulaInsertBtn.disabled = false;
        formulaInsertBtn.textContent = "Insert into Illustrator";
      }
      if (!parsed) {
        return;
      }
      if (!parsed.ok) {
        setError(parsed.error || "Formula insert failed.");
        setStatus("Could not insert formula.");
        addMessage("system", {
          text: "Formula insert failed: " + (parsed.error || "Host action failed.")
        });
        return;
      }
      setStatus("Formula inserted into Illustrator.");
      addMessage("assistant", {
        text: "已插入公式：当前 LaTeX 已作为 SVG 放入 Illustrator。",
        metaText: "Formula Tool"
      });
    });
  }

  function refreshContext(onComplete) {
    setStatus("Refreshing Illustrator context...");
    inspectSelection(function (selectionOk) {
      inspectDocument(function (documentOk) {
        inspectReference(function (referenceOk) {
          var ok = !!selectionOk && !!documentOk && !!referenceOk;
          if (ok) {
            setStatus("Selection, document, and reference metadata loaded.");
          }
          if (onComplete) {
            onComplete(ok);
          }
        });
      });
    });
  }

  function readFileAsDataUrl(file, done) {
    var reader = new FileReader();
    reader.onload = function () {
      done(null, {
        type: "uploaded",
        name: file.name || "clipboard-image.png",
        mime_type: file.type || "image/*",
        data: reader.result,
        size_bytes: file.size || 0
      });
    };
    reader.onerror = function () {
      done(new Error("Could not read image."));
    };
    reader.readAsDataURL(file);
  }

  function appendScreenshot(record) {
    state.screenshots.push(record);
    renderAttachments();
    renderContext();
    setStatus("Image attached.");
  }

  function handleFile(file) {
    if (!file) {
      return;
    }
    setError("");
    setStatus("Reading image...");
    readFileAsDataUrl(file, function (error, record) {
      if (error) {
        setError(error.message);
        setStatus("Image upload failed.");
        return;
      }
      appendScreenshot(record);
    });
  }

  function getPromptText() {
    return promptEditor ? String(promptEditor.value || "").replace(/\u00A0/g, " ").trim() : "";
  }

  function resetPromptEditorInput() {
    var value;
    var start;
    var end;
    var originalPlaceholder;
    var parent;
    var nextSibling;
    var replacement;
    if (!promptEditor) {
      return;
    }
    try {
      value = promptEditor.value;
      start = typeof promptEditor.selectionStart === "number" ? promptEditor.selectionStart : null;
      end = typeof promptEditor.selectionEnd === "number" ? promptEditor.selectionEnd : null;
      originalPlaceholder = promptEditor.getAttribute("placeholder") || "";
      parent = promptEditor.parentNode;
      nextSibling = promptEditor.nextSibling;
      replacement = promptEditor.cloneNode(false);
      replacement.value = value;
      replacement.setAttribute("placeholder", "Resetting input...");
      promptEditor.blur();
      if (parent) {
        if (nextSibling) {
          parent.insertBefore(replacement, nextSibling);
        } else {
          parent.appendChild(replacement);
        }
        parent.removeChild(promptEditor);
      }
      promptEditor = replacement;
      window.setTimeout(function () {
        try {
          promptEditor.value = value;
          promptEditor.setAttribute("placeholder", originalPlaceholder);
          promptEditor.focus();
          if (start !== null && end !== null) {
            promptEditor.setSelectionRange(start, end);
          }
        } catch (focusError) {
          // Best-effort manual input reset only.
          promptEditor.setAttribute("placeholder", originalPlaceholder);
        }
      }, 40);
    } catch (error) {
      // Best-effort manual input reset only.
      if (promptEditor) {
        promptEditor.setAttribute("placeholder", originalPlaceholder || "Type your question here. You can also paste an image with Ctrl+V.");
      }
    }
  }

  function clearComposer() {
    if (promptEditor) {
      promptEditor.value = "";
    }
    if (screenshotInput) {
      screenshotInput.value = "";
    }
    state.screenshots = [];
    renderAttachments();
    renderContext();
  }

  function resetChat() {
    clearComposer();
    resetFormulaTool();
    resetShortcutTool();
    closeFormulaPanel();
    closeShortcutPanel();
    state.lastAction = null;
    renderContext();
    setError("");
    showEmptyState();
    setStatus("New chat started. Illustrator context will refresh automatically when you send.");
  }

  function setReference() {
    setError("");
    setStatus("Setting reference object...");
    evalHostScript("illustratorHelper.setReferenceFromSelectionJSON()", function (raw) {
      var parsed = parseHostResponse(raw);
      if (!parsed) {
        return;
      }
      if (!parsed.ok) {
        setError(parsed.error || "Set reference failed.");
        setStatus("Could not set reference object.");
        addMessage("system", {
          text: "\u8bbe\u7f6e\u53c2\u8003\u5bf9\u8c61\u5931\u8d25\uff1a" + (parsed.error || "\u8bf7\u5148\u53ea\u9009\u4e2d 1 \u4e2a\u5bf9\u8c61\u3002")
        });
        return;
      }
      state.referenceMetadata = parsed.data;
      renderReferencePill();
      renderContext();
      setStatus("Reference object set.");
      addMessage("system", {
        text: "\u5df2\u8bbe\u7f6e\u53c2\u8003\u5bf9\u8c61\uff0c\u73b0\u5728\u53ef\u4ee5\u8bf4\u201c\u548c\u53c2\u8003\u5bf9\u8c61\u4e00\u6837\u5bbd\u201d\u3001\u201c\u548c\u53c2\u8003\u76f4\u7ebf\u4e00\u6837\u957f\u201d\u6216\u201c\u548c\u53c2\u8003\u5bf9\u8c61\u53f3\u5bf9\u9f50\u201d\u3002"
      });
    });
  }

  function clearReference() {
    setError("");
    setStatus("Clearing reference object...");
    evalHostScript("illustratorHelper.clearReferenceJSON()", function (raw) {
      var parsed = parseHostResponse(raw);
      if (!parsed) {
        return;
      }
      if (!parsed.ok) {
        setError(parsed.error || "Clear reference failed.");
        setStatus("Could not clear reference object.");
        return;
      }
      state.referenceMetadata = {
        is_set: false,
        typename: null,
        layer_name: null,
        width: null,
        height: null,
        is_straight_line: false,
        line_length: null,
        filled: null,
        stroked: null,
        fill_color: null,
        stroke_color: null,
        stroke_width: null,
        source_document_name: null
      };
      renderReferencePill();
      renderContext();
      setStatus("Reference object cleared.");
    });
  }

  function executeAction(action, button) {
    var script;
    var originalText;
    var resizePercent;
    var alignMode;
    var distributeMode;
    var matchMode;
    var successMessage;
    var actionError;

    actionError = getActionValidationError(action);
    if (actionError) {
      addMessage("system", {
        text: "\u8fd9\u6b21\u8fd4\u56de\u7684\u52a8\u4f5c\u53c2\u6570\u4e0d\u5b8c\u6574\uff0c\u6682\u65f6\u4e0d\u4f1a\u6267\u884c\uff1a" + actionError
      });
      return;
    }

    if (action.action_type === "fit_artboard_to_selection") {
      script = "illustratorHelper.fitArtboardToSelectionJSON()";
      successMessage = "\u5df2\u6267\u884c\uff1a\u753b\u677f\u5df2\u9002\u914d\u5230\u5f53\u524d\u9009\u533a\u3002";
    } else if (action.action_type === "resize_selection") {
      resizePercent = normalizeResizePercent(action);
      script = "illustratorHelper.resizeSelectionJSON(" + resizePercent + ")";
      successMessage = "\u5df2\u6267\u884c\uff1a\u5f53\u524d\u9009\u533a\u5df2\u7f29\u653e\u5230 " + resizePercent + "%\u3002";
    } else if (action.action_type === "align_selection") {
      alignMode = action.params.align_mode;
      script = 'illustratorHelper.alignSelectionJSON("' + alignMode + '")';
      successMessage = buildAlignSuccessMessage(alignMode);
    } else if (action.action_type === "align_to_reference") {
      alignMode = action.params.align_mode;
      script = 'illustratorHelper.alignSelectionToReferenceJSON("' + alignMode + '")';
      successMessage = "\u5df2\u6267\u884c\uff1a\u5f53\u524d\u9009\u533a\u5df2\u76f8\u5bf9\u53c2\u8003\u5bf9\u8c61\u5b8c\u6210" + ({
        left: "\u5de6\u5bf9\u9f50",
        right: "\u53f3\u5bf9\u9f50",
        top: "\u9876\u5bf9\u9f50",
        bottom: "\u5e95\u5bf9\u9f50",
        hcenter: "\u6c34\u5e73\u5c45\u4e2d\u5bf9\u9f50",
        vcenter: "\u5782\u76f4\u5c45\u4e2d\u5bf9\u9f50",
        center: "\u4e2d\u5fc3\u5bf9\u9f50"
      }[alignMode] || "\u5bf9\u9f50") + "\u3002";
    } else if (action.action_type === "distribute_selection") {
      distributeMode = action.params.distribute_mode;
      script = 'illustratorHelper.distributeSelectionJSON("' + distributeMode + '")';
      successMessage = buildDistributeSuccessMessage(distributeMode);
    } else if (action.action_type === "match_reference_size") {
      matchMode = action.params.match_mode;
      script = 'illustratorHelper.matchSelectionToReferenceJSON("' + matchMode + '")';
      successMessage = buildReferenceMatchSuccessMessage(matchMode);
    } else if (action.action_type === "match_reference_length") {
      script = "illustratorHelper.matchSelectionLengthToReferenceJSON()";
      successMessage = buildReferenceLengthSuccessMessage();
    } else if (action.action_type === "match_reference_color") {
      matchMode = action.params.match_mode;
      script = 'illustratorHelper.matchSelectionColorToReferenceJSON("' + matchMode + '")';
      successMessage = buildReferenceColorSuccessMessage(matchMode);
    } else {
      addMessage("system", {
        text: "\u5f53\u524d\u8fd8\u4e0d\u652f\u6301\u6267\u884c\u8fd9\u4e2a\u52a8\u4f5c\uff1a" + action.action_type
      });
      return;
    }

    originalText = button ? button.textContent : "";
    if (button) {
      button.disabled = true;
      button.textContent = "\u6267\u884c\u4e2d...";
    }
    setError("");
    setStatus("Executing action in Illustrator...");

    evalHostScript(script, function (raw) {
      var parsed = parseHostResponse(raw);
      var ok;

      if (button) {
        button.textContent = "\u5df2\u6267\u884c";
      }

      if (!parsed) {
        addMessage("system", {
          text: "\u6267\u884c\u52a8\u4f5c\u65f6\u6ca1\u6709\u62ff\u5230\u53ef\u89e3\u6790\u7684\u5bbf\u4e3b\u8fd4\u56de\u3002\u8bf7\u6253\u5f00 Debug \u67e5\u770b\u9519\u8bef\u65e5\u5fd7\u3002"
        });
        return;
      }

      if (!parsed.ok) {
        if (button) {
          button.disabled = false;
          button.textContent = originalText;
        }
        setError(parsed.error || "Host action failed.");
        setStatus("Illustrator action failed.");
        addMessage("system", {
          text: "\u6267\u884c\u5931\u8d25\uff1a" + (parsed.error || "\u5bbf\u4e3b\u52a8\u4f5c\u5931\u8d25\u3002")
        });
        return;
      }

      ok = parsed.data && parsed.data.success === true;
      setStatus(ok ? "Illustrator action succeeded." : "Illustrator action finished.");
      refreshContext();
      addMessage("assistant", {
        text: ok ? successMessage : "\u52a8\u4f5c\u5df2\u6267\u884c\uff0c\u8bf7\u68c0\u67e5\u5f53\u524d\u6587\u6863\u7ed3\u679c\u3002",
        metaText: "Action executed: " + action.action_type
      });
    });
  }

  function addMessage(role, options) {
    var row = document.createElement("div");
    var bubble = document.createElement("div");
    var title = document.createElement("div");
    var content = document.createElement("div");
    var list;
    var imageGrid;
    var meta;
    var actionBox;
    var actionButton;
    var action;
    var i;

    clearChatEmptyState();

    row.className = "message message-" + role;
    if (options && options.extraClass) {
      row.className += " " + options.extraClass;
    }
    bubble.className = "bubble";
    title.className = "bubble-title";
    title.textContent =
      role === "user"
        ? "You"
        : role === "assistant" || role === "thinking"
          ? "Codex"
          : "System";
    bubble.appendChild(title);

    if (options && options.text) {
      content.textContent = options.text || "";
      bubble.appendChild(content);
    }

    if (options && options.steps && options.steps.length) {
      list = document.createElement("ol");
      list.className = "bubble-list";
      for (i = 0; i < options.steps.length; i += 1) {
        var li = document.createElement("li");
        li.textContent = options.steps[i];
        list.appendChild(li);
      }
      bubble.appendChild(list);
    }

    if (options && options.images && options.images.length) {
      imageGrid = document.createElement("div");
      imageGrid.className = "bubble-image-grid";
      for (i = 0; i < options.images.length; i += 1) {
        imageGrid.appendChild(createThumb(options.images[i], false, i));
      }
      bubble.appendChild(imageGrid);
    }

    action = options && options.action ? options.action : null;
    if (isExecutableAction(action)) {
      actionBox = document.createElement("div");
      actionBox.className = "action-box";

      meta = document.createElement("div");
      meta.className = "bubble-meta";
      meta.textContent =
        "\u5efa\u8bae\u52a8\u4f5c\uff1a" +
        action.action_type +
        (action.reason ? " | " + action.reason : "");
      actionBox.appendChild(meta);

      if (action.confirm_required) {
        actionButton = document.createElement("button");
        actionButton.className = "action-button";
        actionButton.type = "button";
        actionButton.textContent = "\u786e\u8ba4\u6267\u884c";
        actionButton.onclick = function () {
          executeAction(action, actionButton);
        };
        actionBox.appendChild(actionButton);
      }

      bubble.appendChild(actionBox);
    }

    if (options && options.metaText) {
      meta = document.createElement("div");
      meta.className = "bubble-meta";
      meta.textContent = options.metaText;
      bubble.appendChild(meta);
    }

    row.appendChild(bubble);
    chatFeed.appendChild(row);
    chatFeed.scrollTop = chatFeed.scrollHeight;
    return row;
  }

  function buildAssistantMessage(response) {
    var textParts = [];
    var related = [];
    var action = isExecutableAction(response.proposed_action) ? response.proposed_action : null;
    var i;

    if (response.shortcut_result) {
      if (response.shortcut_result.keys) {
        textParts.push("\u5feb\u6377\u952e\uff1a\n" + response.shortcut_result.keys);
      }
      if (response.shortcut_result.command_name) {
        textParts.push("\u4f5c\u7528\uff1a\n" + response.shortcut_result.command_name);
      }
      if (response.shortcut_result.menu_path) {
        textParts.push("\u83dc\u5355\u8def\u5f84\uff1a\n" + response.shortcut_result.menu_path);
      }
      if (response.shortcut_result.note) {
        textParts.push("\u8865\u5145\u8bf4\u660e\uff1a\n" + response.shortcut_result.note);
      }
    }

    if (response.related_shortcuts && response.related_shortcuts.length) {
      for (i = 0; i < response.related_shortcuts.length; i += 1) {
        related.push(
          (response.related_shortcuts[i].command_name || "\u547d\u4ee4") +
            "\uff1a " +
            (response.related_shortcuts[i].keys || "\u65e0\u9ed8\u8ba4\u5feb\u6377\u952e")
        );
      }
    }

    if (!textParts.length && response.explanation_steps && response.explanation_steps.length && (!response.steps || !response.steps.length)) {
      textParts.push(response.explanation_steps.join("\n"));
    }

    return {
      text: textParts.join("\n\n"),
      steps: response.steps && response.steps.length ? response.steps : [],
      action: action,
      metaText:
        "Route: " +
        (response.route || "unknown") +
        " | Style: " +
        (response.answer_style || "unknown") +
        (related.length ? " | Related: " + related.join("\uff1b") : "")
    };
  }

  function requestPlan() {
    var xhr;
    var userPrompt = getPromptText();
    var payload;
    var sentImages;
    var thinkingMessage;

    if (!userPrompt && !state.screenshots.length) {
      setError("Please enter a question or attach at least one image.");
      setStatus("Nothing to send yet.");
      return;
    }

    setError("");
    setStatus("Preparing request...");
    setSendingState(true);
    refreshContext(function () {
      payload = JSON.stringify({
        user_prompt: userPrompt,
        screenshots: state.screenshots,
        selection_metadata: state.selectionMetadata,
        document_metadata: state.documentMetadata,
        reference_metadata: state.referenceMetadata
      });
      sentImages = state.screenshots.slice(0);

      addMessage("user", {
        text: userPrompt || "(image only)",
        images: sentImages
      });
      thinkingMessage = addMessage("thinking", {
        text: "\u6b63\u5728\u601d\u8003...",
        extraClass: "message-thinking"
      });

      xhr = new XMLHttpRequest();
      xhr.open("POST", "http://127.0.0.1:8000/api/plan", true);
      xhr.setRequestHeader("Content-Type", "application/json");
      xhr.onreadystatechange = function () {
        var data;
        if (xhr.readyState !== 4) {
          return;
        }

        if (xhr.status < 200 || xhr.status >= 300) {
          if (thinkingMessage && thinkingMessage.parentNode) {
            thinkingMessage.parentNode.removeChild(thinkingMessage);
          }
          setSendingState(false);
          setError("AI request failed: HTTP " + xhr.status + "\n" + xhr.responseText);
          setStatus("Backend request failed.");
          addMessage("system", {
            text: "The backend request failed. Open Debug to inspect the error log."
          });
          return;
        }

        try {
          data = JSON.parse(xhr.responseText);
        } catch (error) {
          if (thinkingMessage && thinkingMessage.parentNode) {
            thinkingMessage.parentNode.removeChild(thinkingMessage);
          }
          setSendingState(false);
          setError("Could not parse backend response: " + xhr.responseText);
          setStatus("Backend responded with invalid JSON.");
          addMessage("system", {
            text: "The backend responded with invalid JSON. Open Debug to inspect the raw error."
          });
          return;
        }

        state.lastAction = data.proposed_action;
        setProvider(data.provider);
        renderContext();
        if (thinkingMessage && thinkingMessage.parentNode) {
          thinkingMessage.parentNode.removeChild(thinkingMessage);
        }
        addMessage("assistant", buildAssistantMessage(data));
        clearComposer();
        setSendingState(false);
        setStatus("AI plan request succeeded.");
      };
      xhr.onerror = function () {
        if (thinkingMessage && thinkingMessage.parentNode) {
          thinkingMessage.parentNode.removeChild(thinkingMessage);
        }
        setSendingState(false);
        setError("Network request failed. Make sure http://127.0.0.1:8000 is running and the backend was restarted.");
        setStatus("Could not reach backend.");
        addMessage("system", {
          text: "Could not reach the backend server. Open Debug to inspect the error log."
        });
      };

      setStatus("Requesting AI plan from backend...");
      xhr.send(payload);
    });
  }

  window.onerror = function (message, source, lineno, colno) {
    setError("Page script error:\n" + message + "\n" + source + ":" + lineno + ":" + colno);
    setStatus("Page script crashed.");
  };

  if (window.addEventListener) {
    window.addEventListener("unhandledrejection", function (event) {
      var reason = event && event.reason ? String(event.reason) : "unknown";
      setError("Unhandled promise rejection:\n" + reason);
      setStatus("Page script had a promise error.");
    });

    window.addEventListener("paste", function (event) {
      var items;
      var i;
      if (!event.clipboardData || !event.clipboardData.items) {
        return;
      }
      items = event.clipboardData.items;
      for (i = 0; i < items.length; i += 1) {
        if (items[i].type && items[i].type.indexOf("image/") === 0) {
          event.preventDefault();
          handleFile(items[i].getAsFile());
          return;
        }
      }
    });
  }

  if (screenshotInput) {
    screenshotInput.onchange = function () {
      var file = screenshotInput.files && screenshotInput.files[0];
      handleFile(file);
    };
  }

  if (toolMenuBtn) {
    toolMenuBtn.onclick = function () {
      toggleToolMenu();
    };
  }
  if (toolUploadBtn) {
    toolUploadBtn.onclick = function () {
      toggleToolMenu(false);
      if (screenshotInput) {
        screenshotInput.click();
      }
    };
  }
  if (toolFormulaBtn) {
    toolFormulaBtn.onclick = function () {
      openFormulaPanel();
    };
  }
  if (toolShortcutBtn) {
    toolShortcutBtn.onclick = function () {
      openShortcutPanel();
    };
  }
  if (toolSetReferenceBtn) {
    toolSetReferenceBtn.onclick = function () {
      toggleToolMenu(false);
      setReference();
    };
  }
  if (toolClearReferenceBtn) {
    toolClearReferenceBtn.onclick = function () {
      toggleToolMenu(false);
      clearReference();
    };
  }
  if (toolDiagramBtn) {
    toolDiagramBtn.onclick = function () {
      toggleToolMenu(false);
      addMessage("system", {
        text: "Diagram SVG Tool will be the next explicit tool entry. It is not wired yet in this build."
      });
    };
  }
  if (formulaCloseBtn) {
    formulaCloseBtn.onclick = closeFormulaPanel;
  }
  if (shortcutCloseBtn) {
    shortcutCloseBtn.onclick = closeShortcutPanel;
  }
  if (formulaRenderBtn) {
    formulaRenderBtn.onclick = renderFormula;
  }
  if (formulaStylePaperBtn) {
    formulaStylePaperBtn.onclick = function () {
      setFormulaStyle("paper_serif");
    };
  }
  if (formulaStyleSansBtn) {
    formulaStyleSansBtn.onclick = function () {
      setFormulaStyle("sans");
    };
  }
  if (formulaStyleCompactBtn) {
    formulaStyleCompactBtn.onclick = function () {
      setFormulaStyle("compact");
    };
  }
  if (formulaInsertBtn) {
    formulaInsertBtn.onclick = insertFormulaIntoIllustrator;
  }
  if (shortcutQueryBtn) {
    shortcutQueryBtn.onclick = queryShortcutTool;
  }

  if (sendBtn) {
    sendBtn.onclick = requestPlan;
  }

  if (inputResetBtn) {
    inputResetBtn.onclick = function () {
      if (inputResetFeedbackTimer) {
        window.clearTimeout(inputResetFeedbackTimer);
        inputResetFeedbackTimer = null;
      }
      setInputResetButtonState("Resetting...", true);
      resetPromptEditorInput();
      setStatus("Input reset started. The editor is being rebuilt now.");
      inputResetFeedbackTimer = window.setTimeout(function () {
        setInputResetButtonState("Reset done", true);
        setStatus("Input reset completed. Try typing again now.");
        inputResetFeedbackTimer = window.setTimeout(function () {
          setInputResetButtonState("Reset input", false);
          inputResetFeedbackTimer = null;
        }, 1600);
      }, 180);
    };
  }

  if (newChatBtn) {
    newChatBtn.onclick = resetChat;
  }

  document.onclick = function (event) {
    var target = event && event.target;
    if (toolMenu && toolMenuBtn && target !== toolMenuBtn && !toolMenu.contains(target)) {
      toggleToolMenu(false);
    }
  };

  setProvider("unknown");
  setSendingState(false);
  setInputResetButtonState("Reset input", false);
  showEmptyState();
  renderAttachments();
  setFormulaStyle("paper_serif");
  resetFormulaTool();
  resetShortcutTool();
  renderReferencePill();
  renderContext();
  inspectDocument(function (documentOk) {
    inspectReference(function () {
      if (documentOk) {
        setStatus("Ready. Paste an image or type a question.");
        return;
      }
      setStatus("Ready, but document metadata is not available yet.");
    });
  });
}());

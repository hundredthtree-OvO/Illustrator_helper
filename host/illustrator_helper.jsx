var illustratorHelper = (function () {
  var referenceState = null;

  function isArray(value) {
    return Object.prototype.toString.call(value) === "[object Array]";
  }

  function escapeString(value) {
    return String(value)
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"')
      .replace(/\r/g, "\\r")
      .replace(/\n/g, "\\n")
      .replace(/\t/g, "\\t");
  }

  function serialize(value) {
    var i;
    var parts;
    if (value === null || value === undefined) {
      return "null";
    }
    if (typeof value === "string") {
      return '"' + escapeString(value) + '"';
    }
    if (typeof value === "number" || typeof value === "boolean") {
      return String(value);
    }
    if (isArray(value)) {
      parts = [];
      for (i = 0; i < value.length; i += 1) {
        parts.push(serialize(value[i]));
      }
      return "[" + parts.join(",") + "]";
    }
    if (typeof value === "object") {
      parts = [];
      for (i in value) {
        if (value.hasOwnProperty(i)) {
          parts.push('"' + escapeString(i) + '":' + serialize(value[i]));
        }
      }
      return "{" + parts.join(",") + "}";
    }
    return "null";
  }

  function makeResult(ok, data, error) {
    return serialize({
      ok: ok,
      data: data || null,
      error: error || null
    });
  }

  function getActiveDocument() {
    if (!app.documents.length) {
      throw new Error("No active Illustrator document.");
    }
    return app.activeDocument;
  }

  function ensureFolder(path) {
    var folder = new Folder(path);
    if (!folder.exists && !folder.create()) {
      throw new Error("Could not create folder: " + path);
    }
    return folder;
  }

  function roundNumber(value) {
    if (typeof value !== "number" || !isFinite(value)) {
      return null;
    }
    return Math.round(value * 1000) / 1000;
  }

  function colorToDescriptor(color) {
    var components;
    if (!color) {
      return {
        kind: "none",
        label: "NoColor",
        components: []
      };
    }
    if (color.typename === "NoColor") {
      return {
        kind: "none",
        label: "NoColor",
        components: []
      };
    }
    if (color.typename === "RGBColor") {
      components = [roundNumber(color.red), roundNumber(color.green), roundNumber(color.blue)];
      return {
        kind: "rgb",
        label: "RGB(" + components.join(", ") + ")",
        components: components
      };
    }
    if (color.typename === "CMYKColor") {
      components = [roundNumber(color.cyan), roundNumber(color.magenta), roundNumber(color.yellow), roundNumber(color.black)];
      return {
        kind: "cmyk",
        label: "CMYK(" + components.join(", ") + ")",
        components: components
      };
    }
    if (color.typename === "GrayColor") {
      components = [roundNumber(color.gray)];
      return {
        kind: "gray",
        label: "Gray(" + components[0] + ")",
        components: components
      };
    }
    if (color.typename === "SpotColor") {
      components = [roundNumber(color.tint)];
      return {
        kind: "spot",
        label: color.spot && color.spot.name ? color.spot.name : "Spot",
        components: components,
        spot_name: color.spot && color.spot.name ? color.spot.name : null
      };
    }
    return {
      kind: "unsupported",
      label: color.typename || "UnsupportedColor",
      components: []
    };
  }

  function colorFromDescriptor(descriptor) {
    var color;
    if (!descriptor || !descriptor.kind || descriptor.kind === "none") {
      return new NoColor();
    }
    if (descriptor.kind === "rgb") {
      color = new RGBColor();
      color.red = descriptor.components[0] || 0;
      color.green = descriptor.components[1] || 0;
      color.blue = descriptor.components[2] || 0;
      return color;
    }
    if (descriptor.kind === "cmyk") {
      color = new CMYKColor();
      color.cyan = descriptor.components[0] || 0;
      color.magenta = descriptor.components[1] || 0;
      color.yellow = descriptor.components[2] || 0;
      color.black = descriptor.components[3] || 0;
      return color;
    }
    if (descriptor.kind === "gray") {
      color = new GrayColor();
      color.gray = descriptor.components[0] || 0;
      return color;
    }
    if (descriptor.kind === "spot") {
      if (!app.activeDocument || !descriptor.spot_name) {
        throw new Error("Could not restore reference spot color.");
      }
      color = new SpotColor();
      color.spot = app.activeDocument.spots.getByName(descriptor.spot_name);
      color.tint = descriptor.components[0] || 100;
      return color;
    }
    throw new Error("Unsupported reference color type: " + descriptor.kind);
  }

  function applyReferenceFill(item) {
    if (!referenceState) {
      throw new Error("No reference object is set.");
    }
    if (typeof item.filled === "undefined" || typeof item.fillColor === "undefined") {
      throw new Error("Selected object does not support fill color matching.");
    }
    if (!referenceState.filled || !referenceState.fill_color || referenceState.fill_color.kind === "none") {
      item.filled = false;
      item.fillColor = new NoColor();
      return;
    }
    item.filled = true;
    item.fillColor = colorFromDescriptor(referenceState.fill_color);
  }

  function applyReferenceStroke(item) {
    if (!referenceState) {
      throw new Error("No reference object is set.");
    }
    if (typeof item.stroked === "undefined" || typeof item.strokeColor === "undefined") {
      throw new Error("Selected object does not support stroke color matching.");
    }
    if (!referenceState.stroked || !referenceState.stroke_color || referenceState.stroke_color.kind === "none") {
      item.stroked = false;
      item.strokeColor = new NoColor();
      return;
    }
    item.stroked = true;
    item.strokeColor = colorFromDescriptor(referenceState.stroke_color);
  }

  function inspectSelectionJSON() {
    try {
      var doc = getActiveDocument();
      var selection = doc.selection || [];
      var items = [];
      var i;

      for (i = 0; i < selection.length; i += 1) {
        var item = selection[i];
        var straightLine = isStraightLinePathItem(item);
        items.push({
          id: item.uuid || null,
          typename: item.typename || null,
          geometric_bounds: item.geometricBounds || null,
          visible_bounds: item.visibleBounds || null,
          layer_name: item.layer ? item.layer.name : null,
          is_straight_line: straightLine,
          line_length: straightLine ? getLineLengthFromPathItem(item) : null
        });
      }

      return makeResult(true, {
        has_selection: selection.length > 0,
        items: items
      }, null);
    } catch (error) {
      return makeResult(false, null, error.message || String(error));
    }
  }

  function inspectDocumentJSON() {
    try {
      var doc = getActiveDocument();
      var artboards = [];
      var activeIndex = doc.artboards.getActiveArtboardIndex();
      var i;
      var artboard;

      for (i = 0; i < doc.artboards.length; i += 1) {
        artboard = doc.artboards[i];
        artboards.push({
          index: i,
          rect: artboard.artboardRect || null,
          name: artboard.name || null
        });
      }

      return makeResult(true, {
        document_name: doc.name || null,
        active_artboard_index: activeIndex,
        artboards: artboards
      }, null);
    } catch (error) {
      return makeResult(false, null, error.message || String(error));
    }
  }

  function fitArtboardToSelectionJSON() {
    try {
      var doc = getActiveDocument();
      var result = doc.fitArtboardToSelectedArt(doc.artboards.getActiveArtboardIndex());
      return makeResult(true, {
        success: result === true
      }, null);
    } catch (error) {
      return makeResult(false, null, error.message || String(error));
    }
  }

  function placeFormulaSvgJSON(svgContent, nameHint) {
    try {
      var doc = getActiveDocument();
      var activeArtboard = doc.artboards[doc.artboards.getActiveArtboardIndex()];
      var rect = activeArtboard.artboardRect;
      var safeName = String(nameHint || "formula").replace(/[^a-zA-Z0-9_-]/g, "_");
      var outputFolder = ensureFolder("E:/github_project/Illustrator_helper/artifacts/formulas");
      var file = new File(outputFolder.fsName + "/ih_formula_" + safeName + "_" + new Date().getTime() + ".svg");
      var importedGroup;

      file.encoding = "UTF-8";
      file.lineFeed = "Unix";
      if (!file.open("w")) {
        throw new Error("Could not create temporary SVG file.");
      }
      file.write(String(svgContent || ""));
      file.close();

      importedGroup = doc.groupItems.createFromFile(file);
      importedGroup.position = [rect[0] + 24, rect[1] - 24];

      return makeResult(true, {
        success: true,
        file_path: file.fsName,
        output_folder: outputFolder.fsName,
        artboard_index: doc.artboards.getActiveArtboardIndex()
      }, null);
    } catch (error) {
      return makeResult(false, null, error.message || String(error));
    }
  }

  function setReferenceFromSelectionJSON() {
    try {
      var doc = getActiveDocument();
      var selection = doc.selection || [];
      var item;
      var bounds;

      if (selection.length !== 1) {
        throw new Error("Set reference requires exactly one selected object.");
      }

      item = selection[0];
      bounds = item.geometricBounds;
      var summary = getBoundsSummary(bounds);
      var straightLine = isStraightLinePathItem(item);
      referenceState = {
        typename: item.typename || null,
        layer_name: item.layer ? item.layer.name : null,
        width: bounds[2] - bounds[0],
        height: bounds[1] - bounds[3],
        left: summary.left,
        top: summary.top,
        right: summary.right,
        bottom: summary.bottom,
        centerX: summary.centerX,
        centerY: summary.centerY,
        is_straight_line: straightLine,
        line_length: straightLine ? getLineLengthFromPathItem(item) : null,
        filled: item.filled === true,
        stroked: item.stroked === true,
        fill_color: colorToDescriptor(item.fillColor),
        stroke_color: colorToDescriptor(item.strokeColor),
        stroke_width: typeof item.strokeWidth === "number" ? roundNumber(item.strokeWidth) : null,
        source_document_name: doc.name || null
      };

      return makeResult(true, {
        is_set: true,
        typename: referenceState.typename,
        layer_name: referenceState.layer_name,
        width: referenceState.width,
        height: referenceState.height,
        is_straight_line: referenceState.is_straight_line,
        line_length: referenceState.line_length,
        filled: referenceState.filled,
        stroked: referenceState.stroked,
        fill_color: referenceState.fill_color,
        stroke_color: referenceState.stroke_color,
        stroke_width: referenceState.stroke_width,
        source_document_name: referenceState.source_document_name
      }, null);
    } catch (error) {
      return makeResult(false, null, error.message || String(error));
    }
  }

  function getReferenceJSON() {
    try {
      if (!referenceState) {
        return makeResult(true, {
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
        }, null);
      }
      return makeResult(true, {
        is_set: true,
        typename: referenceState.typename,
        layer_name: referenceState.layer_name,
        width: referenceState.width,
        height: referenceState.height,
        is_straight_line: referenceState.is_straight_line,
        line_length: referenceState.line_length,
        filled: referenceState.filled,
        stroked: referenceState.stroked,
        fill_color: referenceState.fill_color,
        stroke_color: referenceState.stroke_color,
        stroke_width: referenceState.stroke_width,
        source_document_name: referenceState.source_document_name
      }, null);
    } catch (error) {
      return makeResult(false, null, error.message || String(error));
    }
  }

  function clearReferenceJSON() {
    try {
      referenceState = null;
      return makeResult(true, {
        is_set: false
      }, null);
    } catch (error) {
      return makeResult(false, null, error.message || String(error));
    }
  }

  function matchSelectionToReferenceJSON(mode) {
    try {
      var doc = getActiveDocument();
      var selection = doc.selection || [];
      var allowed = {
        width: true,
        height: true,
        both: true
      };
      var i;
      var item;
      var bounds;
      var currentWidth;
      var currentHeight;
      var scaleX;
      var scaleY;

      if (!referenceState) {
        throw new Error("No reference object is set.");
      }
      if (referenceState.is_straight_line) {
        throw new Error("Straight line references should use match line length instead of bounding-box size matching.");
      }
      if (!allowed[mode]) {
        throw new Error("Unsupported reference match mode: " + mode);
      }
      if (!selection.length) {
        throw new Error("No selected Illustrator objects to match.");
      }

      for (i = 0; i < selection.length; i += 1) {
        item = selection[i];
        bounds = item.geometricBounds;
        currentWidth = bounds[2] - bounds[0];
        currentHeight = bounds[1] - bounds[3];
        scaleX = 100;
        scaleY = 100;

        if ((mode === "width" || mode === "both") && currentWidth > 0) {
          scaleX = (referenceState.width / currentWidth) * 100;
        }
        if ((mode === "height" || mode === "both") && currentHeight > 0) {
          scaleY = (referenceState.height / currentHeight) * 100;
        }

        item.resize(
          scaleX,
          scaleY,
          true,
          true,
          true,
          true,
          100,
          Transformation.CENTER
        );
      }

      return makeResult(true, {
        success: true,
        match_mode: mode,
        item_count: selection.length,
        reference_width: referenceState.width,
        reference_height: referenceState.height
      }, null);
    } catch (error) {
      return makeResult(false, null, error.message || String(error));
    }
  }

  function matchSelectionLengthToReferenceJSON() {
    try {
      var doc = getActiveDocument();
      var selection = doc.selection || [];
      var i;
      var item;
      var currentLength;
      var scale;

      if (!referenceState) {
        throw new Error("No reference object is set.");
      }
      if (!referenceState.is_straight_line || !referenceState.line_length) {
        throw new Error("Reference object is not a supported straight line.");
      }
      if (!selection.length) {
        throw new Error("No selected Illustrator objects to match.");
      }

      for (i = 0; i < selection.length; i += 1) {
        item = selection[i];
        if (!isStraightLinePathItem(item)) {
          throw new Error("Match line length only supports simple straight PathItem targets.");
        }
        currentLength = getLineLengthFromPathItem(item);
        if (!(currentLength > 0)) {
          throw new Error("Target line has invalid length.");
        }
        scale = (referenceState.line_length / currentLength) * 100;
        item.resize(
          scale,
          scale,
          true,
          true,
          true,
          true,
          100,
          Transformation.CENTER
        );
      }

      return makeResult(true, {
        success: true,
        match_mode: "line_length",
        item_count: selection.length,
        reference_line_length: referenceState.line_length
      }, null);
    } catch (error) {
      return makeResult(false, null, error.message || String(error));
    }
  }

  function matchSelectionColorToReferenceJSON(mode) {
    try {
      var doc = getActiveDocument();
      var selection = doc.selection || [];
      var allowed = {
        fill: true,
        stroke: true,
        both: true
      };
      var i;
      var item;

      if (!referenceState) {
        throw new Error("No reference object is set.");
      }
      if (!allowed[mode]) {
        throw new Error("Unsupported reference color match mode: " + mode);
      }
      if (!selection.length) {
        throw new Error("No selected Illustrator objects to recolor.");
      }

      if (mode === "fill" && referenceState.fill_color && referenceState.fill_color.kind === "unsupported") {
        throw new Error("Reference fill color type is not supported yet.");
      }
      if (mode === "stroke" && referenceState.stroke_color && referenceState.stroke_color.kind === "unsupported") {
        throw new Error("Reference stroke color type is not supported yet.");
      }
      if (mode === "both") {
        if (referenceState.fill_color && referenceState.fill_color.kind === "unsupported") {
          throw new Error("Reference fill color type is not supported yet.");
        }
        if (referenceState.stroke_color && referenceState.stroke_color.kind === "unsupported") {
          throw new Error("Reference stroke color type is not supported yet.");
        }
      }

      for (i = 0; i < selection.length; i += 1) {
        item = selection[i];
        if (mode === "fill" || mode === "both") {
          applyReferenceFill(item);
        }
        if (mode === "stroke" || mode === "both") {
          applyReferenceStroke(item);
        }
      }

      return makeResult(true, {
        success: true,
        match_mode: mode,
        item_count: selection.length,
        reference_fill: referenceState.fill_color,
        reference_stroke: referenceState.stroke_color
      }, null);
    } catch (error) {
      return makeResult(false, null, error.message || String(error));
    }
  }

  function distributeSelectionJSON(mode) {
    try {
      var doc = getActiveDocument();
      var selection = doc.selection || [];
      var allowed = {
        horizontal_gap: true,
        vertical_gap: true
      };
      var descriptors = [];
      var summary = getSelectionSummary(selection);
      var totalSize = 0;
      var gap;
      var cursor;
      var i;
      var descriptor;

      if (!selection.length) {
        throw new Error("No selected Illustrator objects to distribute.");
      }
      if (selection.length < 3) {
        throw new Error("Distribute selection requires at least three selected objects.");
      }
      if (!allowed[mode]) {
        throw new Error("Unsupported distribute mode: " + mode);
      }

      for (i = 0; i < selection.length; i += 1) {
        descriptors.push(describeSelectionItem(selection[i]));
      }

      if (mode === "horizontal_gap") {
        descriptors.sort(function (leftItem, rightItem) {
          return leftItem.left - rightItem.left;
        });
        for (i = 0; i < descriptors.length; i += 1) {
          totalSize += descriptors[i].width;
        }
        gap = ((summary.right - summary.left) - totalSize) / (descriptors.length - 1);
        cursor = descriptors[0].right + gap;

        for (i = 1; i < descriptors.length - 1; i += 1) {
          descriptor = descriptors[i];
          descriptor.item.position = [cursor, descriptor.top];
          cursor += descriptor.width + gap;
        }
      } else {
        descriptors.sort(function (topItem, bottomItem) {
          return bottomItem.top - topItem.top;
        });
        for (i = 0; i < descriptors.length; i += 1) {
          totalSize += descriptors[i].height;
        }
        gap = ((summary.top - summary.bottom) - totalSize) / (descriptors.length - 1);
        cursor = descriptors[0].bottom - gap;

        for (i = 1; i < descriptors.length - 1; i += 1) {
          descriptor = descriptors[i];
          descriptor.item.position = [descriptor.left, cursor];
          cursor -= descriptor.height + gap;
        }
      }

      return makeResult(true, {
        success: true,
        distribute_mode: mode,
        item_count: selection.length
      }, null);
    } catch (error) {
      return makeResult(false, null, error.message || String(error));
    }
  }

  function alignSelectionJSON(mode) {
    try {
      var doc = getActiveDocument();
      var selection = doc.selection || [];
      var allowed = {
        left: true,
        right: true,
        top: true,
        bottom: true,
        hcenter: true,
        vcenter: true,
        center: true
      };
      var summary = getSelectionSummary(selection);
      var i;
      var item;
      var bounds;
      var width;
      var height;
      var newLeft;
      var newTop;

      if (!selection.length) {
        throw new Error("No selected Illustrator objects to align.");
      }
      if (selection.length < 2) {
        throw new Error("Align selection requires at least two selected objects.");
      }
      if (!allowed[mode]) {
        throw new Error("Unsupported align mode: " + mode);
      }

      for (i = 0; i < selection.length; i += 1) {
        item = selection[i];
        bounds = item.geometricBounds;
        width = bounds[2] - bounds[0];
        height = bounds[1] - bounds[3];
        newLeft = bounds[0];
        newTop = bounds[1];

        if (mode === "left") {
          newLeft = summary.left;
        } else if (mode === "right") {
          newLeft = summary.right - width;
        } else if (mode === "top") {
          newTop = summary.top;
        } else if (mode === "bottom") {
          newTop = summary.bottom + height;
        } else if (mode === "hcenter") {
          newLeft = summary.centerX - (width / 2);
        } else if (mode === "vcenter") {
          newTop = summary.centerY + (height / 2);
        }

        item.position = [newLeft, newTop];
      }

      return makeResult(true, {
        success: true,
        align_mode: mode,
        item_count: selection.length
      }, null);
    } catch (error) {
      return makeResult(false, null, error.message || String(error));
    }
  }

  function alignSelectionToReferenceJSON(mode) {
    try {
      var doc = getActiveDocument();
      var selection = doc.selection || [];
      var allowed = {
        left: true,
        right: true,
        top: true,
        bottom: true,
        hcenter: true,
        vcenter: true
      };
      var i;
      var item;
      var bounds;
      var width;
      var height;
      var newLeft;
      var newTop;

      if (!referenceState) {
        throw new Error("No reference object is set.");
      }
      if (!selection.length) {
        throw new Error("No selected Illustrator objects to align.");
      }
      if (!allowed[mode]) {
        throw new Error("Unsupported reference align mode: " + mode);
      }

      for (i = 0; i < selection.length; i += 1) {
        item = selection[i];
        bounds = item.geometricBounds;
        width = bounds[2] - bounds[0];
        height = bounds[1] - bounds[3];
        newLeft = bounds[0];
        newTop = bounds[1];

        if (mode === "left") {
          newLeft = referenceState.left;
        } else if (mode === "right") {
          newLeft = referenceState.right - width;
        } else if (mode === "top") {
          newTop = referenceState.top;
        } else if (mode === "bottom") {
          newTop = referenceState.bottom + height;
        } else if (mode === "hcenter") {
          newLeft = referenceState.centerX - (width / 2);
        } else if (mode === "vcenter") {
          newTop = referenceState.centerY + (height / 2);
        } else if (mode === "center") {
          newLeft = referenceState.centerX - (width / 2);
          newTop = referenceState.centerY + (height / 2);
        }

        item.position = [newLeft, newTop];
      }

      return makeResult(true, {
        success: true,
        align_mode: mode,
        item_count: selection.length
      }, null);
    } catch (error) {
      return makeResult(false, null, error.message || String(error));
    }
  }

  function describeSelectionItem(item) {
    var bounds = item.geometricBounds;
    return {
      item: item,
      left: bounds[0],
      top: bounds[1],
      right: bounds[2],
      bottom: bounds[3],
      width: bounds[2] - bounds[0],
      height: bounds[1] - bounds[3]
    };
  }

  function getSelectionSummary(selection) {
    var left = null;
    var top = null;
    var right = null;
    var bottom = null;
    var i;
    var bounds;

    for (i = 0; i < selection.length; i += 1) {
      bounds = selection[i].geometricBounds;
      if (left === null || bounds[0] < left) {
        left = bounds[0];
      }
      if (top === null || bounds[1] > top) {
        top = bounds[1];
      }
      if (right === null || bounds[2] > right) {
        right = bounds[2];
      }
      if (bottom === null || bounds[3] < bottom) {
        bottom = bounds[3];
      }
    }

    return {
      left: left,
      top: top,
      right: right,
      bottom: bottom,
      centerX: left + ((right - left) / 2),
      centerY: bottom + ((top - bottom) / 2)
    };
  }

  function getBoundsSummary(bounds) {
    return {
      left: bounds[0],
      top: bounds[1],
      right: bounds[2],
      bottom: bounds[3],
      centerX: bounds[0] + ((bounds[2] - bounds[0]) / 2),
      centerY: bounds[3] + ((bounds[1] - bounds[3]) / 2)
    };
  }

  function pointsEqual(pointA, pointB) {
    if (!pointA || !pointB) {
      return false;
    }
    return pointA[0] === pointB[0] && pointA[1] === pointB[1];
  }

  function isStraightLinePathItem(item) {
    var points;
    if (!item || item.typename !== "PathItem" || !item.pathPoints || item.pathPoints.length !== 2) {
      return false;
    }
    points = item.pathPoints;
    return (
      pointsEqual(points[0].anchor, points[0].leftDirection) &&
      pointsEqual(points[0].anchor, points[0].rightDirection) &&
      pointsEqual(points[1].anchor, points[1].leftDirection) &&
      pointsEqual(points[1].anchor, points[1].rightDirection)
    );
  }

  function getLineLengthFromPathItem(item) {
    var points;
    var dx;
    var dy;
    if (!isStraightLinePathItem(item)) {
      return null;
    }
    points = item.pathPoints;
    dx = points[1].anchor[0] - points[0].anchor[0];
    dy = points[1].anchor[1] - points[0].anchor[1];
    return Math.sqrt((dx * dx) + (dy * dy));
  }

  function resizeSelectionJSON(scalePercent) {
    try {
      var doc = getActiveDocument();
      var selection = doc.selection || [];
      var percent = Number(scalePercent);
      var i;

      if (!selection.length) {
        throw new Error("No selected Illustrator objects to resize.");
      }
      if (!isFinite(percent) || percent <= 0) {
        throw new Error("Invalid resize scale percent.");
      }

      for (i = 0; i < selection.length; i += 1) {
        selection[i].resize(
          percent,
          percent,
          true,
          true,
          true,
          true,
          percent,
          Transformation.CENTER
        );
      }

      return makeResult(true, {
        success: true,
        scale_percent: percent,
        item_count: selection.length
      }, null);
    } catch (error) {
      return makeResult(false, null, error.message || String(error));
    }
  }

  return {
    inspectSelectionJSON: inspectSelectionJSON,
    inspectDocumentJSON: inspectDocumentJSON,
    setReferenceFromSelectionJSON: setReferenceFromSelectionJSON,
    getReferenceJSON: getReferenceJSON,
    clearReferenceJSON: clearReferenceJSON,
    matchSelectionToReferenceJSON: matchSelectionToReferenceJSON,
    matchSelectionLengthToReferenceJSON: matchSelectionLengthToReferenceJSON,
    matchSelectionColorToReferenceJSON: matchSelectionColorToReferenceJSON,
    placeFormulaSvgJSON: placeFormulaSvgJSON,
    fitArtboardToSelectionJSON: fitArtboardToSelectionJSON,
    distributeSelectionJSON: distributeSelectionJSON,
    alignSelectionJSON: alignSelectionJSON,
    alignSelectionToReferenceJSON: alignSelectionToReferenceJSON,
    resizeSelectionJSON: resizeSelectionJSON
  };
}());

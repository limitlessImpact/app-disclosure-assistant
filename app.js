"use strict";

(function () {

  /* ---------------------------------------------------------------------
   * Constants / reference data
   * ------------------------------------------------------------------- */

  var STORAGE_KEY = "app-disclosure-assistant-v1";

  var PI_KINDS = [
    { key: "identity", label: "Identity details" },
    { key: "contact", label: "Contact details" },
    { key: "dob", label: "Date of birth / age" },
    { key: "financial", label: "Financial or payment information" },
    { key: "transaction", label: "Transaction or account activity" },
    { key: "location", label: "Location or IP address" },
    { key: "employment", label: "Employment or education history" },
    { key: "health", label: "Health information", sensitive: true },
    { key: "disability", label: "Disability or support needs", sensitive: true },
    { key: "biometric", label: "Biometric information or templates", sensitive: true },
    { key: "criminal", label: "Criminal history", sensitive: true },
    { key: "govid", label: "Government identifiers" },
    { key: "inferences", label: "Inferences or scores generated about the person" }
  ];
  var PI_KIND_KEYS = PI_KINDS.map(function (k) { return k.key; }).concat(["other"]);

  var SOURCE_LABELS = {
    "in-house": "In-house built",
    "third-party": "Third-party product",
    "employee-tool": "Employee-permitted or directed tool",
    "other": "Other"
  };

  var EXCEPTION_KEYS = [
    "health_service", "trades_personal_info", "commonwealth_contractor",
    "tenancy_database", "credit_reporting_body", "amlctf",
    "employee_association", "protection_ballots", "cdr_accredited",
    "related_business", "prescribed_regulation", "opted_in"
  ];

  var CLASSES = {
    inscope: { key: "inscope", label: "Likely in scope of APP 1.7", css: "in-scope", defaultInclude: true, verify: false },
    possible: { key: "possible", label: "Possibly in scope — depends on individual circumstances", css: "possible", defaultInclude: true, verify: true },
    uncertain: { key: "uncertain", label: "Uncertain — information incomplete", css: "uncertain", defaultInclude: true, verify: true },
    carveout: { key: "carveout", label: "Likely out of scope — documentation carve-out (OAIC Chapter 1 [1.40])", css: "out", defaultInclude: false, verify: true },
    out: { key: "out", label: "Likely out of scope of APP 1.7, subject to legal review", css: "out", defaultInclude: false, verify: false }
  };

  var RESULTS = {
    agency: {
      key: "agency", cssClass: "ok", likelyEntity: true,
      text: "Likely an APP entity (agency). Continue to the inventory. Confirm with legal counsel."
    },
    turnover: {
      key: "turnover", cssClass: "ok", likelyEntity: true,
      text: "Likely an APP entity on the annual-turnover test. Continue to the inventory. Confirm with legal counsel."
    },
    exception: {
      key: "exception", cssClass: "warn", likelyEntity: true,
      text: "May be an APP entity despite the small-business turnover threshold, because an official exception may apply. Continue to the inventory. [VERIFY WITH LEGAL COUNSEL]."
    },
    stateTerritory: {
      key: "stateTerritory", cssClass: "warn", likelyEntity: false,
      text: "This tool is written for APP entities under the Commonwealth Privacy Act. State or Territory authorities are generally not APP entities. [VERIFY WITH LEGAL COUNSEL] about any State or Territory privacy obligations. You may still use the later steps as a drafting aid if counsel confirms a similar disclosure is appropriate."
    },
    notAppEntity: {
      key: "notAppEntity", cssClass: "warn", likelyEntity: false,
      text: "May not be an APP entity under the small-business operator rules, so APP 1.7–1.9 may not apply. This is not a determination. Exceptions are easy to miss. [VERIFY WITH LEGAL COUNSEL] before deciding not to disclose."
    },
    unsure: {
      key: "unsure", cssClass: "danger", likelyEntity: false,
      text: "Unsure — confirm with legal counsel. You may continue and produce a draft marked as unverified."
    }
  };

  var NOTICES = [
    "This is a conservative drafting aid only. It is not legal advice and is not a determination of compliance.",
    "Uncertain answers should be resolved with legal counsel before an organisation relies on a draft disclosure.",
    "This tool is not OAIC, NDIA, or Australian Government endorsed.",
    "Built with AI assistance by The Steward, for Limitless Impact."
  ];

  var SOURCE_LINES = [
    "Privacy Act 1988 (Cth), Schedule 1, clause 1 (APP 1.7–1.9), inserted by the Privacy and Other Legislation Amendment Act 2024 (Cth), Schedule 1, Part 15 — https://www.legislation.gov.au/C2024A00128/asmade",
    "OAIC Australian Privacy Principles Guidelines, Chapter 1 (version 2.0, updated 30 September 2026) — https://www.oaic.gov.au/privacy/australian-privacy-principles/australian-privacy-principles-guidelines/chapter-1-app-1-open-and-transparent-management-of-personal-information",
    "OAIC APP 1.7–1.9 Transparency Obligation Flowchart (PDF) — https://www.oaic.gov.au/__data/assets/pdf_file/0019/269011/OAIC-APP-1.7-1.9-Transparency-Obligation-Flowchart_v4.pdf"
  ];

  /* ---------------------------------------------------------------------
   * State
   * ------------------------------------------------------------------- */

  var idCounter = 0;
  function uid() {
    idCounter += 1;
    return "item-" + idCounter + "-" + Math.random().toString(36).slice(2, 8);
  }

  function defaultScreener() {
    return { q1: "", q2: "", q4: "", exceptions: [], q3Unsure: false, creditTfn: false };
  }

  var state = {
    org: { name: "" },
    screener: defaultScreener(),
    inventory: []
  };

  var currentStep = 1;
  var includeTouched = false;
  var lastDraftModel = null;

  /* ---------------------------------------------------------------------
   * Classification logic
   * ------------------------------------------------------------------- */

  function classifyEntity(screener) {
    var q1 = screener.q1, q2 = screener.q2, q4 = screener.q4;
    var exceptionTicked = screener.exceptions && screener.exceptions.length > 0;
    var q3Unsure = !!screener.q3Unsure;

    if (q1 === "yes") { return RESULTS.agency; }
    if (q1 === "unsure" || q2 === "unsure" || q4 === "unsure" || q3Unsure) { return RESULTS.unsure; }
    if (q4 === "yes") { return RESULTS.stateTerritory; }
    if (q2 === "yes") { return RESULTS.turnover; }
    if (q2 === "no" && exceptionTicked) { return RESULTS.exception; }
    if (q2 === "no" && !exceptionTicked && q4 === "no") { return RESULTS.notAppEntity; }
    return RESULTS.unsure;
  }

  function classifyItem(item) {
    var role = item.role, significant = item.significant, piused = item.piused;
    var inScopeConditions = piused === "yes" &&
      (role === "solely" || role === "substantial") &&
      (significant === "yes" || significant === "depends");

    if (inScopeConditions) {
      return significant === "depends" ? CLASSES.possible : CLASSES.inscope;
    }
    if (role === "unsure" || significant === "unsure" || piused === "unsure" ||
      role === "" || significant === "" || piused === "") {
      return CLASSES.uncertain;
    }
    if (role === "documentation") {
      return CLASSES.carveout;
    }
    return CLASSES.out;
  }

  /* ---------------------------------------------------------------------
   * Small DOM helpers
   * ------------------------------------------------------------------- */

  function $(id) { return document.getElementById(id); }

  function getRadioValue(form, name) {
    var el = form.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : "";
  }

  function setRadioValue(form, name, value) {
    var radios = form.querySelectorAll('input[name="' + name + '"]');
    radios.forEach(function (r) { r.checked = (r.value === value); });
  }

  function updateArrayFromCheckbox(arr, value, checked) {
    var idx = arr.indexOf(value);
    if (checked && idx === -1) { arr.push(value); }
    if (!checked && idx !== -1) { arr.splice(idx, 1); }
  }

  function cap(s) {
    if (!s) { return s; }
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function orgName() {
    var n = (state.org.name || "").trim();
    return n || "the organisation";
  }

  function itemKinds(item) {
    var out = [];
    PI_KINDS.forEach(function (k) {
      if (item.piKinds.indexOf(k.key) !== -1) {
        out.push({ text: k.label, sensitive: !!k.sensitive });
      }
    });
    if (item.piKinds.indexOf("other") !== -1 && item.piOtherText && item.piOtherText.trim()) {
      out.push({ text: item.piOtherText.trim(), sensitive: false });
    }
    return out;
  }

  function pathwayText(item) {
    if (item.role === "solely") { return "Made solely by a computer program (APP 1.8(b))"; }
    if (item.role === "substantial") { return "Computer program substantially and directly related to making the decision (APP 1.8(c))"; }
    if (item.role === "documentation") { return "Documentation only — generally outside APP 1.7 (OAIC Chapter 1 [1.40])"; }
    return "Unsure — confirm pathway with legal counsel";
  }

  /* ---------------------------------------------------------------------
   * Screener rendering
   * ------------------------------------------------------------------- */

  function syncScreenerFormFromState() {
    var form = $("screener-form");
    setRadioValue(form, "q1", state.screener.q1);
    setRadioValue(form, "q2", state.screener.q2);
    setRadioValue(form, "q4", state.screener.q4);
    form.querySelectorAll('input[name="exception"]').forEach(function (cb) {
      cb.checked = state.screener.exceptions.indexOf(cb.value) !== -1;
    });
    $("q3-unsure").checked = !!state.screener.q3Unsure;
    $("credit-tfn-warning").checked = !!state.screener.creditTfn;
    $("org-name").value = state.org.name || "";
  }

  function renderScreenerResult() {
    var result = classifyEntity(state.screener);
    var box = $("screener-result");
    box.className = "result-box " + result.cssClass;
    box.textContent = "";
    var p = document.createElement("p");
    p.textContent = result.text;
    box.appendChild(p);
  }

  function onScreenerFormEvent(e) {
    var t = e.target;
    if (t.name === "q1") { state.screener.q1 = t.value; }
    else if (t.name === "q2") { state.screener.q2 = t.value; }
    else if (t.name === "q4") { state.screener.q4 = t.value; }
    else if (t.name === "exception") { updateArrayFromCheckbox(state.screener.exceptions, t.value, t.checked); }
    else if (t.id === "q3-unsure") { state.screener.q3Unsure = t.checked; }
    else if (t.id === "credit-tfn-warning") { state.screener.creditTfn = t.checked; }
    else if (t.id === "org-name") { state.org.name = t.value; }
    else { return; }
    renderScreenerResult();
    updateDraft();
  }

  /* ---------------------------------------------------------------------
   * Inventory form
   * ------------------------------------------------------------------- */

  function readItemFormRoleFields() {
    var form = $("item-form");
    return {
      role: getRadioValue(form, "role"),
      significant: getRadioValue(form, "significant"),
      piused: getRadioValue(form, "piused")
    };
  }

  function renderClassificationPreview(classification) {
    var container = $("classification-preview");
    container.innerHTML = "";
    var badge = document.createElement("span");
    badge.className = "badge " + classification.css;
    badge.textContent = classification.label;
    var p = document.createElement("p");
    p.appendChild(badge);
    container.appendChild(p);

    var helper = $("include-helper");
    helper.textContent = classification.defaultInclude ?
      "Default: included in the draft, because this item is " + classification.label.toLowerCase() + ". You can override this below." :
      "Default: not included in the draft, because this item is " + classification.label.toLowerCase() + ". You can override this below.";
  }

  function onItemFieldChange(e) {
    if (e.target.id === "item-include") {
      includeTouched = true;
      return;
    }
    var classification = classifyItem(readItemFormRoleFields());
    renderClassificationPreview(classification);
    if (!includeTouched) {
      $("item-include").checked = classification.defaultInclude;
    }
  }

  function resetItemForm() {
    var form = $("item-form");
    form.reset();
    $("item-id").value = "";
    $("pi-other-text").value = "";
    includeTouched = false;
    $("item-submit-btn").textContent = "Add to inventory";
    $("item-cancel-btn").hidden = true;
    var blankClassification = classifyItem({ role: "", significant: "", piused: "" });
    renderClassificationPreview(blankClassification);
    $("item-include").checked = blankClassification.defaultInclude;
  }

  function setFormFromItem(item) {
    var form = $("item-form");
    $("item-id").value = item.id;
    $("item-name").value = item.name;
    $("item-description").value = item.description;
    $("item-source").value = item.source || "in-house";
    document.querySelectorAll("#pi-kinds-grid input[type=checkbox]").forEach(function (cb) {
      cb.checked = item.piKinds.indexOf(cb.value) !== -1;
    });
    $("pi-other-text").value = item.piOtherText || "";
    $("item-decision").value = item.decision;
    setRadioValue(form, "role", item.role);
    setRadioValue(form, "significant", item.significant);
    setRadioValue(form, "piused", item.piused);
    $("item-oversight").value = item.oversight || "";
    includeTouched = true;
    $("item-include").checked = item.includeInDraft;
    renderClassificationPreview(classifyItem(item));
    $("item-submit-btn").textContent = "Save changes";
    $("item-cancel-btn").hidden = false;
  }

  function onItemFormSubmit(e) {
    e.preventDefault();
    var name = $("item-name").value.trim();
    if (!name) { $("item-name").focus(); return; }

    var piKinds = Array.prototype.slice.call(
      document.querySelectorAll("#pi-kinds-grid input[type=checkbox]:checked")
    ).map(function (cb) { return cb.value; });

    var form = $("item-form");
    var item = {
      id: $("item-id").value || uid(),
      name: name,
      description: $("item-description").value.trim(),
      source: $("item-source").value,
      piKinds: piKinds,
      piOtherText: $("pi-other-text").value.trim(),
      decision: $("item-decision").value.trim(),
      role: getRadioValue(form, "role"),
      significant: getRadioValue(form, "significant"),
      piused: getRadioValue(form, "piused"),
      oversight: $("item-oversight").value.trim(),
      includeInDraft: $("item-include").checked
    };

    var existingIdx = state.inventory.findIndex(function (i) { return i.id === item.id; });
    if (existingIdx !== -1) { state.inventory[existingIdx] = item; }
    else { state.inventory.push(item); }

    resetItemForm();
    renderInventoryTable();
    updateDraft();
  }

  /* ---------------------------------------------------------------------
   * Inventory table
   * ------------------------------------------------------------------- */

  function renderInventoryTable() {
    var tbody = $("inventory-tbody");
    tbody.innerHTML = "";
    var empty = $("inventory-empty");

    if (state.inventory.length === 0) {
      empty.hidden = false;
      return;
    }
    empty.hidden = true;

    state.inventory.forEach(function (item) {
      var classification = classifyItem(item);
      var tr = document.createElement("tr");

      var tdName = document.createElement("td");
      tdName.textContent = item.name;
      tr.appendChild(tdName);

      var tdDecision = document.createElement("td");
      tdDecision.textContent = item.decision;
      tr.appendChild(tdDecision);

      var tdClass = document.createElement("td");
      var badge = document.createElement("span");
      badge.className = "badge " + classification.css;
      badge.textContent = classification.label;
      tdClass.appendChild(badge);
      tr.appendChild(tdClass);

      var tdInclude = document.createElement("td");
      var includeCb = document.createElement("input");
      includeCb.type = "checkbox";
      includeCb.checked = item.includeInDraft;
      includeCb.setAttribute("aria-label", "Include \"" + item.name + "\" in draft");
      includeCb.addEventListener("change", function () {
        item.includeInDraft = includeCb.checked;
        updateDraft();
      });
      tdInclude.appendChild(includeCb);
      tr.appendChild(tdInclude);

      var tdActions = document.createElement("td");
      tdActions.className = "row-actions";
      var editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", function () {
        setFormFromItem(item);
        $("item-name").focus();
      });
      var removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "danger-btn";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", function () {
        if (!window.confirm('Remove "' + item.name + '" from the inventory?')) { return; }
        var idx = state.inventory.indexOf(item);
        if (idx !== -1) { state.inventory.splice(idx, 1); }
        if ($("item-id").value === item.id) { resetItemForm(); }
        renderInventoryTable();
        updateDraft();
      });
      tdActions.appendChild(editBtn);
      tdActions.appendChild(removeBtn);
      tr.appendChild(tdActions);

      tbody.appendChild(tr);
    });
  }

  /* ---------------------------------------------------------------------
   * Draft generation
   * ------------------------------------------------------------------- */

  function buildDraftModel() {
    var entityResult = classifyEntity(state.screener);
    var org = orgName();
    var included = state.inventory.filter(function (i) { return i.includeInDraft; });

    var counselFlags = [];
    if (!entityResult.likelyEntity) {
      counselFlags.push("Confirm whether " + org + " is an APP entity under the Privacy Act 1988 (Cth) before publishing this section.");
    }
    if (state.screener.creditTfn) {
      counselFlags.push("Confirm separately whether Part IIIA (credit reporting) and/or the Privacy (Tax File Number) Rule 2015 apply — these are not the same as the APP 1.7 obligation.");
    }
    if (state.screener.exceptions.indexOf("health_service") !== -1) {
      counselFlags.push("Confirm the health-service small-business exception actually applies, including whether care or education services could be treated as a health service under the broad statutory definition.");
    }
    state.inventory.forEach(function (item) {
      if (!item.includeInDraft) { return; }
      var c = classifyItem(item);
      var label = item.name || "Untitled item";
      if (item.role === "unsure" || item.significant === "unsure" || item.piused === "unsure" ||
        item.role === "" || item.significant === "" || item.piused === "") {
        counselFlags.push('"' + label + '": one or more classification answers is unsure or incomplete — confirm scope with legal counsel.');
      }
      if (item.significant === "depends") {
        counselFlags.push('"' + label + '": significant effect depends on individual circumstances (e.g. vulnerability) — confirm with legal counsel.');
      }
      if (item.role === "documentation") {
        counselFlags.push('"' + label + '": appears to be a documentation-only use (generally out of scope) but has been included in this draft — confirm with legal counsel.');
      }
      if (item.includeInDraft !== c.defaultInclude) {
        counselFlags.push('"' + label + '": inclusion in the draft was manually overridden from the suggested default — confirm with legal counsel.');
      }
    });
    counselFlags.push("Resolve all flagged items with legal counsel before publishing this disclosure.");

    var openingParagraphs = [];
    if (entityResult.likelyEntity) {
      openingParagraphs.push(
        cap(org) + " is, or expects to be, an APP entity under the Privacy Act 1988 (Cth). From 10 December 2026, " +
        "Australian Privacy Principle (APP) 1.7 requires an APP entity to include certain information in its APP privacy policy " +
        "if the entity has arranged for a computer program to make, or to do a thing substantially and directly related to making, " +
        "a decision that could reasonably be expected to significantly affect an individual’s rights or interests, where personal " +
        "information about the individual is used in the operation of the program. The following describes, in general terms, the " +
        "kinds of personal information used and the kinds of decisions concerned."
      );
    } else {
      openingParagraphs.push(
        "[VERIFY WITH LEGAL COUNSEL: confirm whether " + org + " is an APP entity under the Privacy Act 1988 (Cth) before publishing this section.] " +
        "If " + org + " is an APP entity, Australian Privacy Principle (APP) 1.7 requires it, from 10 December 2026, to include certain information " +
        "in its APP privacy policy if it has arranged for a computer program to make, or to do a thing substantially and directly related to making, " +
        "a decision that could reasonably be expected to significantly affect an individual’s rights or interests, where personal information about " +
        "the individual is used in the operation of the program. The following describes, in general terms, the kinds of personal information used " +
        "and the kinds of decisions concerned, in case this disclosure applies."
      );
    }

    if (included.length === 0) {
      openingParagraphs.push(
        cap(org) + " has assessed its current computer programs and, subject to legal review, has not identified decisions that meet " +
        "all of the conditions in APP 1.7(a)–(c). This section will be updated if that changes. " +
        "[VERIFY WITH LEGAL COUNSEL: confirm this assessment before publishing.]"
      );
    }

    var allKindsMap = {};
    included.forEach(function (item) {
      itemKinds(item).forEach(function (k) {
        allKindsMap[k.text] = k.sensitive || !!allKindsMap[k.text];
      });
    });
    var piKindsList = Object.keys(allKindsMap).sort().map(function (text) {
      return { text: text, sensitive: allKindsMap[text] };
    });

    var groups = {};
    var groupOrder = [];
    included.forEach(function (item) {
      var kinds = itemKinds(item);
      var kindKey = kinds.map(function (k) { return k.text; }).sort().join("|");
      var groupKey = item.role + "::" + kindKey;
      if (!groups[groupKey]) {
        groups[groupKey] = { pathway: pathwayText(item), kinds: kinds, decisions: [], oversightNotes: [] };
        groupOrder.push(groupKey);
      }
      groups[groupKey].decisions.push(item.decision && item.decision.trim() ? item.decision.trim() : item.name);
      if (item.oversight && item.oversight.trim()) { groups[groupKey].oversightNotes.push(item.oversight.trim()); }
    });
    var tableRows = groupOrder.map(function (key) {
      var g = groups[key];
      return {
        decisionText: g.decisions.join("; "),
        pathwayText: g.pathway,
        kinds: g.kinds,
        oversightText: g.oversightNotes.length ? g.oversightNotes.join(" ") : "Not provided."
      };
    });

    return {
      heading: "Computer programs and decisions that may significantly affect you",
      openingParagraphs: openingParagraphs,
      piKindsList: piKindsList,
      tableRows: tableRows,
      commercialSentence: "This disclosure does not need to include commercially sensitive or trade-secret details of how these computer programs operate (OAIC APP Guidelines, Chapter 1, [1.67]); it still identifies the required kinds of personal information and kinds of decisions.",
      contactPlaceholder: "[VERIFY WITH LEGAL COUNSEL: insert the organisation’s contact method and any review or complaint pathway, including how to complain to the OAIC where applicable.]",
      sourceLines: SOURCE_LINES,
      notices: NOTICES,
      counselFlags: counselFlags,
      includedCount: included.length
    };
  }

  function renderDraft(model) {
    var container = $("draft-container");
    container.innerHTML = "";

    if (model.counselFlags.length) {
      var banner = document.createElement("div");
      banner.className = "counsel-banner";
      var bh = document.createElement("h3");
      bh.textContent = "Review before publishing";
      banner.appendChild(bh);
      var ul = document.createElement("ul");
      model.counselFlags.forEach(function (f) {
        var li = document.createElement("li");
        li.textContent = f;
        ul.appendChild(li);
      });
      banner.appendChild(ul);
      container.appendChild(banner);
    }

    var article = document.createElement("article");
    article.className = "draft-article";

    var h3 = document.createElement("h3");
    h3.textContent = model.heading;
    article.appendChild(h3);

    model.openingParagraphs.forEach(function (text) {
      var p = document.createElement("p");
      if (text.indexOf("[VERIFY WITH LEGAL COUNSEL") === 0) { p.className = "counsel-inline"; }
      p.textContent = text;
      article.appendChild(p);
    });

    if (model.piKindsList.length) {
      var h4a = document.createElement("h4");
      h4a.textContent = "Kinds of personal information used";
      article.appendChild(h4a);
      var kindsUl = document.createElement("ul");
      model.piKindsList.forEach(function (k) {
        var li = document.createElement("li");
        if (k.sensitive) {
          var strong = document.createElement("strong");
          strong.className = "sensitive";
          strong.textContent = k.text;
          li.appendChild(strong);
          li.appendChild(document.createTextNode(" (sensitive information)"));
        } else {
          li.textContent = k.text;
        }
        kindsUl.appendChild(li);
      });
      article.appendChild(kindsUl);
    }

    if (model.tableRows.length) {
      var h4b = document.createElement("h4");
      h4b.textContent = "Kinds of decisions";
      article.appendChild(h4b);

      var table = document.createElement("table");
      var thead = document.createElement("thead");
      var headRow = document.createElement("tr");
      ["Kind of decision or decision-related action", "Pathway (APP 1.8(b)/(c))", "Kinds of personal information used", "Human oversight / review notes"].forEach(function (text) {
        var th = document.createElement("th");
        th.scope = "col";
        th.textContent = text;
        headRow.appendChild(th);
      });
      thead.appendChild(headRow);
      table.appendChild(thead);

      var tbody = document.createElement("tbody");
      model.tableRows.forEach(function (row) {
        var tr = document.createElement("tr");

        var tdDecision = document.createElement("td");
        tdDecision.textContent = row.decisionText;
        tr.appendChild(tdDecision);

        var tdPathway = document.createElement("td");
        tdPathway.textContent = row.pathwayText;
        tr.appendChild(tdPathway);

        var tdKinds = document.createElement("td");
        row.kinds.forEach(function (k, idx) {
          if (idx > 0) { tdKinds.appendChild(document.createTextNode(", ")); }
          if (k.sensitive) {
            var strong = document.createElement("strong");
            strong.className = "sensitive";
            strong.textContent = k.text;
            tdKinds.appendChild(strong);
          } else {
            tdKinds.appendChild(document.createTextNode(k.text));
          }
        });
        tr.appendChild(tdKinds);

        var tdOversight = document.createElement("td");
        tdOversight.textContent = row.oversightText;
        tr.appendChild(tdOversight);

        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      article.appendChild(table);
    }

    var pCommercial = document.createElement("p");
    pCommercial.textContent = model.commercialSentence;
    article.appendChild(pCommercial);

    var pContact = document.createElement("p");
    pContact.className = "counsel-inline";
    pContact.textContent = model.contactPlaceholder;
    article.appendChild(pContact);

    var h4c = document.createElement("h4");
    h4c.textContent = "Sources";
    article.appendChild(h4c);
    var sourceUl = document.createElement("ul");
    sourceUl.className = "source-line";
    model.sourceLines.forEach(function (s) {
      var li = document.createElement("li");
      li.textContent = s;
      sourceUl.appendChild(li);
    });
    article.appendChild(sourceUl);

    var noticeDiv = document.createElement("div");
    noticeDiv.className = "notice-block";
    model.notices.forEach(function (n) {
      var p = document.createElement("p");
      p.textContent = n;
      noticeDiv.appendChild(p);
    });
    article.appendChild(noticeDiv);

    container.appendChild(article);
  }

  function updateDraft() {
    var model = buildDraftModel();
    lastDraftModel = model;
    renderDraft(model);
  }

  /* ---------------------------------------------------------------------
   * Markdown / plain-text export of the draft
   * ------------------------------------------------------------------- */

  function mdEscape(s) {
    return (s || "").toString().replace(/\|/g, "\\|").replace(/\n/g, " ");
  }

  function draftModelToMarkdown(model) {
    var lines = [];
    lines.push("# APP Disclosure Assistant — draft output");
    lines.push("");
    lines.push("_Generated by the APP Disclosure Assistant (browser-only, client-side tool). This is not legal advice and is not a determination of compliance. Not OAIC, NDIA, or Australian Government endorsed. Built with AI assistance by The Steward, for Limitless Impact._");
    lines.push("");
    if (model.counselFlags.length) {
      lines.push("## Review before publishing");
      model.counselFlags.forEach(function (f) { lines.push("- " + f); });
      lines.push("");
    }
    lines.push("## " + model.heading);
    lines.push("");
    model.openingParagraphs.forEach(function (p) { lines.push(p); lines.push(""); });
    if (model.piKindsList.length) {
      lines.push("### Kinds of personal information used");
      model.piKindsList.forEach(function (k) {
        lines.push("- " + (k.sensitive ? "**" + k.text + "**" : k.text) + (k.sensitive ? " (sensitive information)" : ""));
      });
      lines.push("");
    }
    if (model.tableRows.length) {
      lines.push("### Kinds of decisions");
      lines.push("");
      lines.push("| Kind of decision or decision-related action | Pathway | Kinds of personal information used | Human oversight / review notes |");
      lines.push("| --- | --- | --- | --- |");
      model.tableRows.forEach(function (r) {
        var kindsText = r.kinds.map(function (k) { return k.sensitive ? "**" + k.text + "**" : k.text; }).join(", ");
        lines.push("| " + mdEscape(r.decisionText) + " | " + mdEscape(r.pathwayText) + " | " + kindsText + " | " + mdEscape(r.oversightText) + " |");
      });
      lines.push("");
    }
    lines.push(model.commercialSentence);
    lines.push("");
    lines.push(model.contactPlaceholder);
    lines.push("");
    lines.push("### Sources");
    model.sourceLines.forEach(function (s) { lines.push("- " + s); });
    lines.push("");
    lines.push("### Notices");
    model.notices.forEach(function (n) { lines.push("- " + n); });
    lines.push("");
    lines.push("## Inventory (as entered)");
    lines.push("");
    if (state.inventory.length === 0) {
      lines.push("_No inventory items recorded._");
    } else {
      lines.push("| Name | Decision | Classification | Included in draft |");
      lines.push("| --- | --- | --- | --- |");
      state.inventory.forEach(function (item) {
        var c = classifyItem(item);
        lines.push("| " + mdEscape(item.name) + " | " + mdEscape(item.decision) + " | " + mdEscape(c.label) + " | " + (item.includeInDraft ? "Yes" : "No") + " |");
      });
    }
    return lines.join("\n");
  }

  function draftModelToPlainText(model) {
    var lines = [];
    if (model.counselFlags.length) {
      lines.push("REVIEW BEFORE PUBLISHING:");
      model.counselFlags.forEach(function (f) { lines.push("- " + f); });
      lines.push("");
    }
    lines.push(model.heading);
    lines.push("");
    model.openingParagraphs.forEach(function (p) { lines.push(p); lines.push(""); });
    if (model.piKindsList.length) {
      lines.push("Kinds of personal information used:");
      model.piKindsList.forEach(function (k) { lines.push("- " + k.text + (k.sensitive ? " (sensitive information)" : "")); });
      lines.push("");
    }
    if (model.tableRows.length) {
      lines.push("Kinds of decisions:");
      model.tableRows.forEach(function (r, idx) {
        lines.push((idx + 1) + ". " + r.decisionText);
        lines.push("   Pathway: " + r.pathwayText);
        lines.push("   Kinds of personal information used: " + r.kinds.map(function (k) { return k.text; }).join(", "));
        lines.push("   Human oversight / review notes: " + r.oversightText);
      });
      lines.push("");
    }
    lines.push(model.commercialSentence);
    lines.push("");
    lines.push(model.contactPlaceholder);
    lines.push("");
    lines.push("Sources: " + model.sourceLines.join(" | "));
    lines.push("");
    lines.push(model.notices.join(" "));
    return lines.join("\n");
  }

  /* ---------------------------------------------------------------------
   * File download / clipboard / JSON / localStorage
   * ------------------------------------------------------------------- */

  function downloadFile(filename, content, mime) {
    var blob = new Blob([content], { type: mime + ";charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function copyDraftToClipboard() {
    var text = draftModelToPlainText(lastDraftModel || buildDraftModel());
    var fallbackNote = $("copy-fallback-note");
    fallbackNote.hidden = true;

    function fallbackSelect() {
      var el = $("draft-container");
      var range = document.createRange();
      range.selectNodeContents(el);
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      fallbackNote.hidden = false;
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(fallbackSelect);
    } else {
      fallbackSelect();
    }
  }

  function exportJSON() {
    var payload = {
      version: 1,
      exportedFrom: "APP Disclosure Assistant",
      org: state.org,
      screener: state.screener,
      inventory: state.inventory
    };
    downloadFile("app-disclosure-assistant-assessment.json", JSON.stringify(payload, null, 2), "application/json");
  }

  function sanitizeScreener(raw) {
    raw = raw || {};
    var yesNoUnsure = ["yes", "no", "unsure", ""];
    return {
      q1: yesNoUnsure.indexOf(raw.q1) !== -1 ? raw.q1 : "",
      q2: yesNoUnsure.indexOf(raw.q2) !== -1 ? raw.q2 : "",
      q4: yesNoUnsure.indexOf(raw.q4) !== -1 ? raw.q4 : "",
      exceptions: Array.isArray(raw.exceptions) ? raw.exceptions.filter(function (v) { return EXCEPTION_KEYS.indexOf(v) !== -1; }) : [],
      q3Unsure: !!raw.q3Unsure,
      creditTfn: !!raw.creditTfn
    };
  }

  function sanitizeItem(raw) {
    raw = raw || {};
    var roleVals = ["solely", "substantial", "documentation", "unsure", ""];
    var sigVals = ["yes", "no", "depends", "unsure", ""];
    var yesNoUnsure = ["yes", "no", "unsure", ""];
    var sourceVals = ["in-house", "third-party", "employee-tool", "other"];
    return {
      id: (typeof raw.id === "string" && raw.id) ? raw.id : uid(),
      name: String(raw.name || "").slice(0, 200),
      description: String(raw.description || "").slice(0, 600),
      source: sourceVals.indexOf(raw.source) !== -1 ? raw.source : "in-house",
      piKinds: Array.isArray(raw.piKinds) ? raw.piKinds.filter(function (v) { return PI_KIND_KEYS.indexOf(v) !== -1; }) : [],
      piOtherText: String(raw.piOtherText || "").slice(0, 200),
      decision: String(raw.decision || "").slice(0, 400),
      role: roleVals.indexOf(raw.role) !== -1 ? raw.role : "",
      significant: sigVals.indexOf(raw.significant) !== -1 ? raw.significant : "",
      piused: yesNoUnsure.indexOf(raw.piused) !== -1 ? raw.piused : "",
      oversight: String(raw.oversight || "").slice(0, 500),
      includeInDraft: !!raw.includeInDraft
    };
  }

  function applySanitizedState(raw) {
    raw = raw || {};
    state.org = { name: String((raw.org && raw.org.name) || "").slice(0, 200) };
    state.screener = sanitizeScreener(raw.screener);
    state.inventory = Array.isArray(raw.inventory) ? raw.inventory.map(sanitizeItem) : [];
    resetItemForm();
    renderAll();
  }

  function setLocalStatus(text) {
    $("local-save-status").textContent = text;
  }

  function saveLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ org: state.org, screener: state.screener, inventory: state.inventory }));
      setLocalStatus("Saved to this browser.");
    } catch (e) {
      setLocalStatus("Could not save: local storage is unavailable or full.");
    }
  }

  function loadLocalData() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) { setLocalStatus("No locally saved data found."); return; }
      applySanitizedState(JSON.parse(raw));
      setLocalStatus("Loaded from this browser.");
    } catch (e) {
      setLocalStatus("Could not load local data.");
    }
  }

  function clearLocalData() {
    if (!window.confirm("Delete the assessment saved in this browser? This cannot be undone.")) { return; }
    localStorage.removeItem(STORAGE_KEY);
    setLocalStatus("Local data deleted.");
  }

  /* ---------------------------------------------------------------------
   * Worked examples (FICTIONAL)
   * ------------------------------------------------------------------- */

  var EXAMPLES = [
    {
      title: "E-commerce fraud and refund screening",
      description: "A mid-size online retailer whose rules-plus-machine-learning system flags, and sometimes automatically declines, refunds or places holds on orders using identity, payment, transaction, location and device information. Some holds are fully automated; others are flagged for staff review.",
      why: "it illustrates the APP 1.8(b) “solely automated” pathway alongside the APP 1.8(c) “substantially and directly related” pathway in the same organisation, with a significant effect on contractual refund rights and access to paid goods.",
      build: function () {
        return {
          org: { name: "Northbridge Mercantile Pty Ltd (FICTIONAL)" },
          screener: { q1: "no", q2: "yes", q4: "no", exceptions: [], q3Unsure: false, creditTfn: false },
          inventory: [
            {
              id: uid(), name: "Automated refund decline rules",
              description: "A rules engine that automatically declines or places a hold on refund requests above a calculated risk threshold.",
              source: "third-party",
              piKinds: ["identity", "financial", "transaction", "location"], piOtherText: "",
              decision: "Whether to automatically decline, or place a hold on, a refund request",
              role: "solely", significant: "yes", piused: "yes",
              oversight: "Declines above the threshold are automatic; the finance team can reverse a decline within 5 business days if the customer contacts support.",
              includeInDraft: true
            },
            {
              id: uid(), name: "Fraud risk flagging model",
              description: "A machine-learning model that scores new orders and flags suspicious orders for manual fraud-team review before dispatch.",
              source: "third-party",
              piKinds: ["identity", "financial", "transaction", "location", "other"], piOtherText: "Device identifiers",
              decision: "Whether to flag an order for manual review before it is released or cancelled",
              role: "substantial", significant: "yes", piused: "yes",
              oversight: "Flagged orders are queued for the fraud team; reviewers can release, cancel or request more information, and override the flag in a minority of cases.",
              includeInDraft: true
            }
          ]
        };
      }
    },
    {
      title: "Recruitment CV triage",
      description: "A professional-services firm uses a third-party AI tool to rank job applicants and draft a shortlist recommendation for each role. Hiring managers can disregard the ranking, but usually rely on it.",
      why: "it illustrates “arranged for” via procurement of a third-party tool, the APP 1.8(c) computer-assisted pathway, and a significant effect on access to employment opportunities.",
      build: function () {
        return {
          org: { name: "Harrow & Vale Professional Services (FICTIONAL)" },
          screener: { q1: "no", q2: "yes", q4: "no", exceptions: [], q3Unsure: false, creditTfn: false },
          inventory: [
            {
              id: uid(), name: "CV ranking and shortlist assistant",
              description: "A procured AI tool that ranks job applicants against the role criteria and drafts a shortlist recommendation for hiring managers.",
              source: "third-party",
              piKinds: ["identity", "contact", "employment", "inferences"], piOtherText: "",
              decision: "Which applicants are ranked highly and recommended for interview shortlisting",
              role: "substantial", significant: "yes", piused: "yes",
              oversight: "Hiring managers review the ranked shortlist and can promote or demote any candidate, but in practice usually interview from the top of the ranked list.",
              includeInDraft: true
            }
          ]
        };
      }
    },
    {
      title: "Health and disability intake triage",
      description: "A fictional allied-health and disability-support provider with annual turnover at or below $3 million uses a case-management tool that scores intake urgency and recommends how limited appointment slots are allocated, using health information, disability and support needs, and identity details.",
      why: "it illustrates that a health service provider can be an APP entity even under the small-business turnover threshold, and the “it depends” significant-effect pathway for people experiencing vulnerability.",
      build: function () {
        return {
          org: { name: "Fernlea Allied Health & Support Co-operative (FICTIONAL)" },
          screener: { q1: "no", q2: "no", q4: "no", exceptions: ["health_service"], q3Unsure: false, creditTfn: false },
          inventory: [
            {
              id: uid(), name: "Intake urgency scorer",
              description: "An in-house case-management tool that calculates an urgency score for new intake clients and recommends how limited appointment slots should be allocated.",
              source: "in-house",
              piKinds: ["identity", "health", "disability"], piOtherText: "",
              decision: "The urgency score used to prioritise and allocate limited appointment slots for new clients",
              role: "substantial", significant: "depends", piused: "yes",
              oversight: "Intake coordinators review the score and can manually re-prioritise a client in crisis, but generally follow the score ordering because of client volume.",
              includeInDraft: true
            }
          ]
        };
      }
    },
    {
      title: "Property-management tenancy screening",
      description: "A rental agency with annual turnover above $3 million uses a third-party scoring tool that places an applicant suitability score directly into the staff assessment screen when assessing rental applications.",
      why: "it illustrates a deeply integrated, computer-assisted scoring tool, a significant effect on access to housing, and the distinction between this kind of screening score and the separate “residential tenancy database operator” small-business exception.",
      build: function () {
        return {
          org: { name: "Kestrel Grove Residential Leasing (FICTIONAL)" },
          screener: { q1: "no", q2: "yes", q4: "no", exceptions: [], q3Unsure: false, creditTfn: false },
          inventory: [
            {
              id: uid(), name: "Applicant suitability score",
              description: "A procured scoring tool that calculates a suitability score for rental applicants and displays it directly in the staff assessment screen.",
              source: "third-party",
              piKinds: ["identity", "employment", "financial", "inferences"], piOtherText: "",
              decision: "The suitability score shown to leasing staff when assessing a rental application",
              role: "substantial", significant: "yes", piused: "yes",
              oversight: "The score appears directly alongside the application in the standard assessment screen; staff can disregard it, but the tool is deeply integrated into the usual workflow.",
              includeInDraft: true
            }
          ]
        };
      }
    },
    {
      title: "SaaS credit and risk scoring",
      description: "A fintech/SaaS lender with annual turnover above $3 million uses an in-house model to approve, decline, or set the terms of consumer credit, with a manual review queue that exists but is rarely used.",
      why: "it illustrates a mostly solely-automated APP 1.8(b) pathway, a significant effect on essential banking and credit, and the separate credit-provider / credit-reporting-body / TFN distinction as educational context only.",
      build: function () {
        return {
          org: { name: "Pelican Point Finance (FICTIONAL)" },
          screener: { q1: "no", q2: "yes", q4: "no", exceptions: [], q3Unsure: false, creditTfn: true },
          inventory: [
            {
              id: uid(), name: "Credit decision model",
              description: "An in-house model that decides whether to approve or decline a credit application, and sets the credit limit and interest rate for approved applications.",
              source: "in-house",
              piKinds: ["identity", "financial", "transaction", "inferences"], piOtherText: "",
              decision: "Whether to approve, decline, or set the limit and rate of a consumer credit facility",
              role: "solely", significant: "yes", piused: "yes",
              oversight: "A manual review queue exists for borderline applications, but is rarely used in practice; most decisions are fully automated.",
              includeInDraft: true
            }
          ]
        };
      }
    }
  ];

  function renderExamples() {
    var grid = $("example-grid");
    grid.innerHTML = "";
    EXAMPLES.forEach(function (ex) {
      var card = document.createElement("article");
      card.className = "example-card";

      var tag = document.createElement("span");
      tag.className = "fictional-tag";
      tag.textContent = "FICTIONAL";
      card.appendChild(tag);

      var h3 = document.createElement("h3");
      h3.textContent = ex.title;
      card.appendChild(h3);

      var desc = document.createElement("p");
      desc.textContent = ex.description;
      card.appendChild(desc);

      var why = document.createElement("p");
      why.className = "example-why";
      why.textContent = "Why this is in the set: " + ex.why;
      card.appendChild(why);

      var btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "Load example";
      btn.addEventListener("click", function () { loadExample(ex); });
      card.appendChild(btn);

      grid.appendChild(card);
    });
  }

  function loadExample(example) {
    var snap = example.build();
    state.org = snap.org;
    state.screener = snap.screener;
    state.inventory = snap.inventory;
    resetItemForm();
    renderAll();
    showStep(1);
  }

  function onClearAll() {
    if (!window.confirm("Clear all screener answers and inventory items and start blank? This cannot be undone.")) { return; }
    state.org = { name: "" };
    state.screener = defaultScreener();
    state.inventory = [];
    resetItemForm();
    renderAll();
    showStep(1);
  }

  /* ---------------------------------------------------------------------
   * Step navigation
   * ------------------------------------------------------------------- */

  function showStep(n, opts) {
    opts = opts || {};
    currentStep = n;
    for (var i = 1; i <= 5; i++) {
      $("step-" + i).hidden = (i !== n);
    }
    document.querySelectorAll(".step-btn").forEach(function (btn) {
      var target = parseInt(btn.dataset.goto, 10);
      if (target === n) { btn.setAttribute("aria-current", "step"); }
      else { btn.removeAttribute("aria-current"); }
    });
    $("step-position").textContent = "Step " + n + " of 5";
    $("btn-prev").disabled = (n === 1);
    $("btn-next").disabled = (n === 5);
    $("btn-next").textContent = (n === 5) ? "Finish" : "Continue";
    if (n === 3) { updateDraft(); }
    if (opts.focus !== false) {
      var heading = document.querySelector("#step-" + n + " h2");
      if (heading) {
        heading.setAttribute("tabindex", "-1");
        heading.focus();
      }
    }
  }

  /* ---------------------------------------------------------------------
   * Render-all / init
   * ------------------------------------------------------------------- */

  function renderAll() {
    syncScreenerFormFromState();
    renderScreenerResult();
    renderInventoryTable();
    updateDraft();
  }

  function init() {
    renderExamples();
    renderAll();
    showStep(1, { focus: false });

    var screenerForm = $("screener-form");
    screenerForm.addEventListener("change", onScreenerFormEvent);
    screenerForm.addEventListener("input", onScreenerFormEvent);

    var itemForm = $("item-form");
    itemForm.addEventListener("change", onItemFieldChange);
    itemForm.addEventListener("submit", onItemFormSubmit);
    $("item-cancel-btn").addEventListener("click", resetItemForm);

    $("refresh-draft-btn").addEventListener("click", updateDraft);

    $("clear-all-btn").addEventListener("click", onClearAll);

    $("btn-prev").addEventListener("click", function () { showStep(Math.max(1, currentStep - 1)); });
    $("btn-next").addEventListener("click", function () { showStep(Math.min(5, currentStep + 1)); });
    document.querySelectorAll(".step-btn").forEach(function (btn) {
      btn.addEventListener("click", function () { showStep(parseInt(btn.dataset.goto, 10)); });
    });

    $("print-btn").addEventListener("click", function () { window.print(); });

    $("export-md-btn").addEventListener("click", function () {
      downloadFile("app-disclosure-assistant-draft.md", draftModelToMarkdown(lastDraftModel || buildDraftModel()), "text/markdown");
    });

    $("copy-draft-btn").addEventListener("click", copyDraftToClipboard);

    $("export-json-btn").addEventListener("click", exportJSON);

    $("import-json-input").addEventListener("change", function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) { return; }
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(reader.result);
          applySanitizedState(data);
          setLocalStatus("Loaded assessment from file.");
        } catch (err) {
          window.alert("That file could not be read as a valid assessment JSON export.");
        }
        e.target.value = "";
      };
      reader.readAsText(file);
    });

    $("save-local-btn").addEventListener("click", saveLocal);
    $("load-local-btn").addEventListener("click", loadLocalData);
    $("clear-local-btn").addEventListener("click", clearLocalData);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();

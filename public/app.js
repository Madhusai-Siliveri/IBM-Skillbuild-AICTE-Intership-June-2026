// APP STATE AND LOGIC - STARTUP BLUEPRINT GENERATOR AGENT

document.addEventListener('DOMContentLoaded', () => {
  // Elements
  const connectionStatus = document.getElementById('connectionStatus');
  const openConfigBtn = document.getElementById('openConfigBtn');
  const openKbBtn = document.getElementById('openKbBtn');
  const configModal = document.getElementById('configModal');
  const closeConfigModalBtn = document.getElementById('closeConfigModalBtn');
  const kbModal = document.getElementById('kbModal');
  const closeKbModalBtn = document.getElementById('closeKbModalBtn');
  
  const configForm = document.getElementById('configForm');
  const apiKeyInput = document.getElementById('apiKeyInput');
  const projectIdInput = document.getElementById('projectIdInput');
  const regionInput = document.getElementById('regionInput');
  const clearConfigBtn = document.getElementById('clearConfigBtn');

  const kbUploadForm = document.getElementById('kbUploadForm');
  const kbFilename = document.getElementById('kbFilename');
  const kbContent = document.getElementById('kbContent');
  const kbFilesContainer = document.getElementById('kbFilesContainer');

  const generatorForm = document.getElementById('generatorForm');
  const startupIdea = document.getElementById('startupIdea');
  const industry = document.getElementById('industry');
  const budget = document.getElementById('budget');
  const generateBtn = document.getElementById('generateBtn');

  const idleState = document.getElementById('idleState');
  const loadingState = document.getElementById('loadingState');
  const loadingPhase = document.getElementById('loadingPhase');
  const progressBar = document.getElementById('progressBar');
  const blueprintResult = document.getElementById('blueprintResult');

  const blueprintVerticalBadge = document.getElementById('blueprintVerticalBadge');
  const blueprintIdeaTitle = document.getElementById('blueprintIdeaTitle');
  const blueprintModeTag = document.getElementById('blueprintModeTag');

  // Tabs
  const tabButtons = document.querySelectorAll('.tab-btn');
  const tabContents = document.querySelectorAll('.tab-content');

  // Active Blueprint Data Store
  let currentBlueprint = null;

  // 1. --- WATSONX CONFIG CONFIGURATION ---
  function updateConnectionStatus() {
    const key = localStorage.getItem('watsonx_api_key');
    const project = localStorage.getItem('watsonx_project_id');
    
    if (key && project) {
      connectionStatus.className = 'connection-status active';
      connectionStatus.querySelector('.status-text').textContent = 'Watsonx Connected (RAG)';
      
      apiKeyInput.value = key;
      projectIdInput.value = project;
      regionInput.value = localStorage.getItem('watsonx_region') || 'us-south';
    } else {
      connectionStatus.className = 'connection-status';
      connectionStatus.querySelector('.status-text').textContent = 'Demo Mode (RAG Enabled)';
      
      apiKeyInput.value = '';
      projectIdInput.value = '';
      regionInput.value = 'us-south';
    }
  }

  // Open / Close Settings Modal
  openConfigBtn.addEventListener('click', () => configModal.classList.add('active'));
  closeConfigModalBtn.addEventListener('click', () => configModal.classList.remove('active'));
  configModal.addEventListener('click', (e) => {
    if (e.target === configModal) configModal.classList.remove('active');
  });

  // Save Settings
  configForm.addEventListener('submit', (e) => {
    e.preventDefault();
    localStorage.setItem('watsonx_api_key', apiKeyInput.value.trim());
    localStorage.setItem('watsonx_project_id', projectIdInput.value.trim());
    localStorage.setItem('watsonx_region', regionInput.value);
    
    updateConnectionStatus();
    configModal.classList.remove('active');
    alert('IBM Watsonx credentials updated successfully!');
  });

  // Clear Settings
  clearConfigBtn.addEventListener('click', () => {
    localStorage.removeItem('watsonx_api_key');
    localStorage.removeItem('watsonx_project_id');
    localStorage.removeItem('watsonx_region');
    
    updateConnectionStatus();
    configModal.classList.remove('active');
    alert('IBM Watsonx credentials cleared. Reverted to Demo RAG mode.');
  });


  // 2. --- PRESET CHIPS LOAD ---
  const presetChips = document.querySelectorAll('.preset-chip');
  presetChips.forEach(chip => {
    chip.addEventListener('click', () => {
      startupIdea.value = chip.getAttribute('data-idea');
      industry.value = chip.getAttribute('data-industry');
      budget.value = chip.getAttribute('data-budget');
      
      // Visual feedback flash
      startupIdea.style.borderColor = 'var(--accent-cyan)';
      setTimeout(() => {
        startupIdea.style.borderColor = '';
      }, 500);
    });
  });


  // 3. --- TABS MANAGEMENT ---
  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.getAttribute('data-tab');
      
      tabButtons.forEach(b => b.classList.remove('active'));
      tabContents.forEach(c => c.classList.remove('active'));
      
      btn.classList.add('active');
      document.getElementById(targetTab).classList.add('active');

      // Trigger width animations for progress bars if loading budget tab
      if (targetTab === 'tab-budget') {
        animateBudgetBars();
      }
    });
  });

  function animateBudgetBars() {
    const bars = document.querySelectorAll('.bar-fill');
    bars.forEach(bar => {
      const width = bar.getAttribute('data-width');
      bar.style.width = width + '%';
    });
  }


  // 4. --- KNOWLEDGE BASE MANAGEMENT ---
  openKbBtn.addEventListener('click', () => {
    kbModal.classList.add('active');
    fetchKbDocuments();
  });
  closeKbModalBtn.addEventListener('click', () => kbModal.classList.remove('active'));
  kbModal.addEventListener('click', (e) => {
    if (e.target === kbModal) kbModal.classList.remove('active');
  });

  async function fetchKbDocuments() {
    kbFilesContainer.innerHTML = '<div style="color:var(--text-muted);font-size:0.85rem;">Loading resources...</div>';
    try {
      const response = await fetch('/api/documents');
      const data = await response.json();
      
      if (data.success) {
        renderKbDocuments(data.documents);
      } else {
        kbFilesContainer.innerHTML = `<div style="color:var(--accent-red);font-size:0.85rem;">Error: ${data.error}</div>`;
      }
    } catch (error) {
      kbFilesContainer.innerHTML = '<div style="color:var(--accent-red);font-size:0.85rem;">Connection to backend failed.</div>';
    }
  }

  function renderKbDocuments(docs) {
    if (docs.length === 0) {
      kbFilesContainer.innerHTML = '<div style="color:var(--text-muted);font-size:0.85rem;padding:20px 0;">No indexed files found.</div>';
      return;
    }

    kbFilesContainer.innerHTML = docs.map(doc => {
      const sizeKB = (doc.size / 1024).toFixed(1);
      const date = new Date(doc.lastModified).toLocaleDateString();
      return `
        <div class="file-row">
          <div class="file-info">
            <h5>${doc.filename}</h5>
            <span>${sizeKB} KB • Modified ${date}</span>
          </div>
          <div class="file-actions">
            <span class="file-chunks-badge">${doc.chunksCount} chunks</span>
            <button class="btn-delete" data-filename="${doc.filename}" title="Delete document">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        </div>
      `;
    }).join('');

    // Attach delete listeners
    const deleteBtns = kbFilesContainer.querySelectorAll('.btn-delete');
    deleteBtns.forEach(btn => {
      btn.addEventListener('click', async () => {
        const filename = btn.getAttribute('data-filename');
        if (confirm(`Are you sure you want to delete '${filename}' from the knowledge base?`)) {
          try {
            const res = await fetch(`/api/documents/${filename}`, { method: 'DELETE' });
            const data = await res.json();
            if (data.success) {
              fetchKbDocuments();
            } else {
              alert('Delete failed: ' + data.error);
            }
          } catch (err) {
            alert('Error deleting file: ' + err.message);
          }
        }
      });
    });
  }

  // Upload Custom Document
  kbUploadForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    let filename = kbFilename.value.trim();
    const content = kbContent.value.trim();

    if (!filename.endsWith('.txt')) {
      filename += '.txt';
    }

    try {
      const response = await fetch('/api/documents/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename, content })
      });
      const data = await response.json();
      
      if (data.success) {
        kbFilename.value = '';
        kbContent.value = '';
        fetchKbDocuments();
        alert(data.message);
      } else {
        alert('Upload failed: ' + data.error);
      }
    } catch (err) {
      alert('Network error uploading document: ' + err.message);
    }
  });


  // 5. --- BLUEPRINT GENERATION ---
  generatorForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const idea = startupIdea.value.trim();
    const ind = industry.value;
    const bud = Number(budget.value);

    // Swap states to Loading
    idleState.classList.remove('active');
    blueprintResult.classList.remove('active');
    loadingState.classList.add('active');

    // Reset progress bar
    progressBar.style.width = '0%';
    
    // Animate loader states
    const phases = [
      { text: "Querying local RAG knowledge base...", pct: 15 },
      { text: "Reading policy guidelines & government schemes...", pct: 35 },
      { text: "Matching accelerator criteria & investment pools...", pct: 55 },
      { text: "Synthesizing structure details via IBM Granite model...", pct: 75 },
      { text: "Drafting complete business model canvas...", pct: 90 }
    ];

    let phaseIndex = 0;
    const interval = setInterval(() => {
      if (phaseIndex < phases.length) {
        loadingPhase.textContent = phases[phaseIndex].text;
        progressBar.style.width = phases[phaseIndex].pct + '%';
        phaseIndex++;
      }
    }, 1500);

    // Call API
    try {
      const apiKey = localStorage.getItem('watsonx_api_key');
      const projectId = localStorage.getItem('watsonx_project_id');
      const region = localStorage.getItem('watsonx_region');

      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idea,
          industry: ind,
          budget: bud,
          apiKey,
          projectId,
          region
        })
      });

      const data = await response.json();
      clearInterval(interval);
      progressBar.style.width = '100%';

      if (data.success) {
        setTimeout(() => {
          loadingState.classList.remove('active');
          blueprintResult.classList.add('active');
          renderBlueprint(data.blueprint, data.mode, data.ragSources, ind, idea);
        }, 600);
      } else {
        clearInterval(interval);
        loadingState.classList.remove('active');
        idleState.classList.add('active');
        alert('Generation failed: ' + data.error);
      }

    } catch (err) {
      clearInterval(interval);
      loadingState.classList.remove('active');
      idleState.classList.add('active');
      alert('API Request failed. Ensure server.js is running locally. Detail: ' + err.message);
    }
  });

  // Render Blueprint JSON onto Dashboard Tabs
  function renderBlueprint(blueprint, mode, ragSources, ind, idea) {
    currentBlueprint = blueprint; // save reference for export

    // Set header titles
    blueprintVerticalBadge.textContent = ind;
    blueprintIdeaTitle.textContent = idea;
    
    // Format Mode
    if (mode === 'granite') {
      blueprintModeTag.innerHTML = '<span style="color:var(--accent-green);font-weight:700;">IBM Granite (RAG Secured)</span>';
    } else if (mode === 'fallback-mock') {
      blueprintModeTag.innerHTML = '<span style="color:var(--accent-yellow);font-weight:700;">Local RAG (Granite Offline Fallback)</span>';
    } else {
      blueprintModeTag.innerHTML = 'Local Simulated RAG (Demo)';
    }

    // Populate Canvas List elements
    populateBmcList('bmc-partners-list', blueprint.canvas.keyPartners);
    populateBmcList('bmc-activities-list', blueprint.canvas.keyActivities);
    populateBmcList('bmc-resources-list', blueprint.canvas.keyResources);
    populateBmcList('bmc-propositions-list', blueprint.canvas.valuePropositions);
    populateBmcList('bmc-relationships-list', blueprint.canvas.customerRelationships);
    populateBmcList('bmc-channels-list', blueprint.canvas.channels);
    populateBmcList('bmc-segments-list', blueprint.canvas.customerSegments);
    populateBmcList('bmc-costs-list', blueprint.canvas.costStructure);
    populateBmcList('bmc-revenues-list', blueprint.canvas.revenueStreams);

    // Populate GTM Timeline
    const gtmTimeline = document.getElementById('gtmTimeline');
    gtmTimeline.innerHTML = blueprint.gtmStrategy.map((step, idx) => `
      <div class="gtm-card glass animate-scale">
        <div class="gtm-badge"></div>
        <h3>${step.phase}</h3>
        <p>${step.action}</p>
      </div>
    `).join('');

    // Populate Financials
    const budgetBars = document.getElementById('budgetBars');
    const budgetTableBody = document.getElementById('budgetTableBody');
    const totalBudget = blueprint.budgetPlanner.reduce((acc, b) => acc + b.amount, 0);

    // Colors mapping for progress bars
    const barClasses = ['bg-dev', 'bg-marketing', 'bg-ops', 'bg-legal'];
    
    budgetBars.innerHTML = blueprint.budgetPlanner.map((item, idx) => {
      const pct = totalBudget > 0 ? Math.round((item.amount / totalBudget) * 100) : 0;
      return `
        <div class="bar-group">
          <div class="bar-labels">
            <span class="bar-label-name">${item.category}</span>
            <span class="bar-label-val">${pct}% ($${item.amount.toLocaleString()})</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill ${barClasses[idx] || 'bg-dev'}" data-width="${pct}" style="width: 0%"></div>
          </div>
        </div>
      `;
    }).join('');

    budgetTableBody.innerHTML = blueprint.budgetPlanner.map((item) => `
      <tr>
        <td><strong>${item.category}</strong></td>
        <td class="text-right budget-val">$${item.amount.toLocaleString()}</td>
        <td>${item.details}</td>
      </tr>
    `).join('');

    // Populate schemes & investors
    const schemesList = document.getElementById('schemesList');
    const investorsList = document.getElementById('investorsList');

    schemesList.innerHTML = blueprint.investorsAndSchemes.schemes.map(sch => `
      <div class="conn-card">
        <h4>${sch.name}</h4>
        <p>${sch.description}</p>
        <div class="conn-action">
          <i class="fa-solid fa-circle-info"></i> ${sch.application}
        </div>
      </div>
    `).join('');

    investorsList.innerHTML = blueprint.investorsAndSchemes.investors.map(inv => `
      <div class="conn-card">
        <h4>${inv.name}</h4>
        <p>${inv.description}</p>
        <div class="conn-action">
          <i class="fa-solid fa-paper-plane"></i> Pitching: ${inv.contact}
        </div>
      </div>
    `).join('');

    // Populate RAG Sources
    const ragSourcesContainer = document.getElementById('ragSourcesContainer');
    if (ragSources && ragSources.length > 0) {
      ragSourcesContainer.innerHTML = ragSources.map(src => `
        <div class="rag-source-item">
          <div class="rag-source-meta">
            <span class="rag-source-name">
              <i class="fa-solid fa-file-lines"></i> ${src.filename}
            </span>
            <span class="rag-source-score">Overlap: ${src.score}</span>
          </div>
          <div class="rag-source-snippet">"${src.snippet}"</div>
        </div>
      `).join('');
    } else {
      ragSourcesContainer.innerHTML = '<div style="color:var(--text-muted);font-size:0.8rem;">No reference RAG documents were retrieved. Search matches were below thresholds.</div>';
    }

    // Set first tab as active
    tabButtons.forEach(b => b.classList.remove('active'));
    tabContents.forEach(c => c.classList.remove('active'));
    tabButtons[0].classList.add('active');
    tabContents[0].classList.add('active');
  }

  function populateBmcList(elementId, items) {
    const listEl = document.getElementById(elementId);
    if (!items || items.length === 0) {
      listEl.innerHTML = '<li>Data pending analysis...</li>';
      return;
    }
    listEl.innerHTML = items.map(item => `<li>${item}</li>`).join('');
  }


  // 6. --- EXPORT ACTION HANDLERS ---
  const printBtn = document.getElementById('printBtn');
  printBtn.addEventListener('click', () => {
    window.print();
  });

  const exportMdBtn = document.getElementById('exportMdBtn');
  exportMdBtn.addEventListener('click', () => {
    if (!currentBlueprint) return;

    const ideaText = blueprintIdeaTitle.textContent;
    const verticalText = blueprintVerticalBadge.textContent;

    let md = `# Startup Blueprint: ${ideaText}\n`;
    md += `**Industry Vertical:** ${verticalText}\n`;
    md += `**Generated At:** ${new Date().toLocaleDateString()}\n\n`;
    md += `***\n\n`;

    md += `## 1. Business Model Canvas\n\n`;
    
    md += `### Key Partners\n`;
    currentBlueprint.canvas.keyPartners.forEach(item => md += `- ${item}\n`);
    md += `\n### Key Activities\n`;
    currentBlueprint.canvas.keyActivities.forEach(item => md += `- ${item}\n`);
    md += `\n### Key Resources\n`;
    currentBlueprint.canvas.keyResources.forEach(item => md += `- ${item}\n`);
    md += `\n### Value Propositions\n`;
    currentBlueprint.canvas.valuePropositions.forEach(item => md += `- ${item}\n`);
    md += `\n### Customer Relationships\n`;
    currentBlueprint.canvas.customerRelationships.forEach(item => md += `- ${item}\n`);
    md += `\n### Channels\n`;
    currentBlueprint.canvas.channels.forEach(item => md += `- ${item}\n`);
    md += `\n### Customer Segments\n`;
    currentBlueprint.canvas.customerSegments.forEach(item => md += `- ${item}\n`);
    md += `\n### Cost Structure\n`;
    currentBlueprint.canvas.costStructure.forEach(item => md += `- ${item}\n`);
    md += `\n### Revenue Streams\n`;
    currentBlueprint.canvas.revenueStreams.forEach(item => md += `- ${item}\n`);
    md += `\n***\n\n`;

    md += `## 2. Go-To-Market (GTM) Strategy\n\n`;
    currentBlueprint.gtmStrategy.forEach(step => {
      md += `### ${step.phase}\n`;
      md += `${step.action}\n\n`;
    });
    md += `***\n\n`;

    md += `## 3. Financial Plan & Estimated Budget\n\n`;
    currentBlueprint.budgetPlanner.forEach(item => {
      md += `### ${item.category}: $${item.amount.toLocaleString()}\n`;
      md += `*Details:* ${item.details}\n\n`;
    });
    md += `***\n\n`;

    md += `## 4. Matching Schemes & Investor Connections\n\n`;
    md += `### Government Schemes\n`;
    currentBlueprint.investorsAndSchemes.schemes.forEach(sch => {
      md += `* **${sch.name}**:\n`;
      md += `  * Description: ${sch.description}\n`;
      md += `  * How to Apply: ${sch.application}\n\n`;
    });
    md += `### Recommended Investors\n`;
    currentBlueprint.investorsAndSchemes.investors.forEach(inv => {
      md += `* **${inv.name}**:\n`;
      md += `  * Description: ${inv.description}\n`;
      md += `  * How to Connect: ${inv.contact}\n\n`;
    });

    // Create file download link
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${ideaText.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_blueprint.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });


  // On startup
  updateConnectionStatus();
});

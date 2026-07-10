const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const KB_DIR = path.join(__dirname, 'knowledge_base');

// Ensure knowledge base directory exists
if (!fs.existsSync(KB_DIR)) {
  fs.mkdirSync(KB_DIR, { recursive: true });
}

// In-memory document store for RAG
let documentChunks = [];

// Stop words list for basic tokenization and filtering
const STOP_WORDS = new Set([
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an', 'and', 'any', 'are', 'arent', 'as', 'at',
  'be', 'because', 'been', 'before', 'being', 'below', 'between', 'both', 'but', 'by', 'cant', 'cannot', 'could',
  'did', 'didnt', 'do', 'does', 'doesnt', 'doing', 'dont', 'down', 'during', 'each', 'few', 'for', 'from', 'further',
  'had', 'hadnt', 'has', 'hasnt', 'have', 'havent', 'having', 'he', 'hed', 'hell', 'hes', 'her', 'here', 'heres',
  'hers', 'herself', 'him', 'himself', 'his', 'how', 'hows', 'i', 'id', 'ill', 'im', 'ive', 'if', 'in', 'into', 'is',
  'isnt', 'it', 'its', 'itself', 'lets', 'me', 'more', 'most', 'mustnt', 'my', 'myself', 'no', 'nor', 'not', 'of',
  'off', 'on', 'once', 'only', 'or', 'other', 'ought', 'our', 'ours', 'ourselves', 'out', 'over', 'own', 'same',
  'shant', 'she', 'shed', 'shell', 'shes', 'should', 'shouldnt', 'so', 'some', 'such', 'than', 'that', 'thats',
  'the', 'their', 'theirs', 'them', 'themselves', 'then', 'there', 'theres', 'these', 'they', 'theyd', 'theyll',
  'theyre', 'theyve', 'this', 'those', 'through', 'to', 'too', 'under', 'until', 'up', 'very', 'was', 'wasnt',
  'we', 'wed', 'well', 'were', 'weve', 'werent', 'what', 'whats', 'when', 'whens', 'where', 'wheres', 'which',
  'while', 'who', 'whos', 'whom', 'why', 'whys', 'with', 'wont', 'would', 'wouldnt', 'you', 'youd', 'youll',
  'youre', 'youve', 'your', 'yours', 'yourself', 'yourselves'
]);

// Tokenization helper
function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .split(/\s+/)
    .filter(word => word && !STOP_WORDS.has(word));
}

// Compute Term Frequency (TF)
function getTF(tokens) {
  const tf = {};
  tokens.forEach(token => {
    tf[token] = (tf[token] || 0) + 1;
  });
  // Normalize
  const total = tokens.length;
  for (const token in tf) {
    tf[token] = tf[token] / total;
  }
  return tf;
}

// Re-index all documents in the knowledge base
function indexKnowledgeBase() {
  documentChunks = [];
  try {
    const files = fs.readdirSync(KB_DIR);
    let idCounter = 0;
    
    files.forEach(file => {
      if (file.endsWith('.txt')) {
        const filePath = path.join(KB_DIR, file);
        const content = fs.readFileSync(filePath, 'utf-8');
        
        // Chunk by markdown sections or blank double lines
        const sections = content.split(/(?=\n## )|\n\n+/);
        
        sections.forEach(section => {
          const trimmed = section.trim();
          if (trimmed.length > 50) {
            const tokens = tokenize(trimmed);
            documentChunks.push({
              id: idCounter++,
              source: file,
              content: trimmed,
              tokens: tokens,
              tf: getTF(tokens)
            });
          }
        });
      }
    });

    // Compute IDF
    const N = documentChunks.length;
    const documentFrequencies = {};
    
    documentChunks.forEach(chunk => {
      const uniqueTokens = new Set(chunk.tokens);
      uniqueTokens.forEach(token => {
        documentFrequencies[token] = (documentFrequencies[token] || 0) + 1;
      });
    });

    documentChunks.forEach(chunk => {
      chunk.tfidf = {};
      for (const token in chunk.tf) {
        const df = documentFrequencies[token] || 1;
        const idf = Math.log(1 + N / df);
        chunk.tfidf[token] = chunk.tf[token] * idf;
      }
    });

    console.log(`Successfully indexed ${documentChunks.length} chunks from ${files.length} documents.`);
  } catch (error) {
    console.error('Error indexing knowledge base:', error);
  }
}

// Simple TF-IDF Vector Search
function searchKnowledgeBase(query, limit = 4) {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return [];
  
  const queryTF = getTF(queryTokens);
  
  const results = documentChunks.map(chunk => {
    let score = 0;
    queryTokens.forEach(token => {
      if (chunk.tfidf && chunk.tfidf[token]) {
        // Dot product between query term weight and doc term weight
        score += (queryTF[token] * chunk.tfidf[token]);
      }
    });
    return {
      chunk,
      score
    };
  });

  // Sort and filter chunks that have some similarity
  return results
    .filter(res => res.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

// Initial index load
indexKnowledgeBase();

// --- IBM Cloud Watsonx Integration ---

// Exchange API Key for IAM Token
async function getIAMToken(apiKey) {
  try {
    const response = await axios.post(
      'https://iam.cloud.ibm.com/identity/token',
      `grant_type=urn:ibm:params:oauth:grant-type:apikey&apikey=${apiKey}`,
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      }
    );
    return response.data.access_token;
  } catch (error) {
    console.error('Error fetching IAM token:', error.response?.data || error.message);
    throw new Error('Authentication with IBM Cloud failed. Check your API key.');
  }
}

// Invoke IBM Granite LLM on Watsonx.ai
async function invokeGranite(prompt, iamToken, projectId, region = 'us-south') {
  const endpoint = `https://${region}.ml.cloud.ibm.com/ml/v1/text/generation?version=2023-05-29`;
  
  const payload = {
    input: prompt,
    parameters: {
      decoding_method: 'greedy',
      max_new_tokens: 1500,
      min_new_tokens: 0,
      repetition_penalty: 1.05
    },
    model_id: 'ibm/granite-13b-chat-v2',
    project_id: projectId
  };

  try {
    const response = await axios.post(endpoint, payload, {
      headers: {
        'Authorization': `Bearer ${iamToken}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      }
    });
    
    if (response.data && response.data.results && response.data.results[0]) {
      return response.data.results[0].generated_text;
    } else {
      throw new Error('Unexpected response format from IBM Watsonx API.');
    }
  } catch (error) {
    console.error('Error invoking IBM Granite:', error.response?.data || error.message);
    throw new Error(`IBM Granite API error: ${error.response?.data?.errors?.[0]?.message || error.message}`);
  }
}

// Helper: generate mockup structure if Watsonx is not connected or fails
function getMockBlueprint(idea, industry, budget, contextChunks) {
  // Extract topics mentioned in context to show RAG influences the output
  const hasSchemes = contextChunks.some(c => c.chunk.source.includes('scheme'));
  const hasFunding = contextChunks.some(c => c.chunk.source.includes('fund'));
  const hasLegal = contextChunks.some(c => c.chunk.source.includes('legal'));

  const matchingSchemes = hasSchemes 
    ? 'Startup India Seed Fund Scheme (SISFS) up to INR 20 Lakhs grant, GST Registration exemption under INR 40 Lakhs turnover.' 
    : 'SIDBI Fund of Funds, Income Tax Exemption under Section 80-IAC (3-year tax holiday).';

  return {
    isMock: true,
    metadata: {
      idea,
      industry,
      budget,
      timestamp: new Date().toISOString()
    },
    canvas: {
      keyPartners: [
        "Cloud hosting providers & API partners",
        "Local industry suppliers & manufacturing units",
        "Co-marketing networks and distributors",
        "Payment gateway & transaction processors"
      ],
      keyActivities: [
        "Platform design, development & continuous iteration",
        "Targeted customer acquisition & digital marketing campaigns",
        "Supply chain management & operations",
        "Compliance monitoring & security auditing"
      ],
      valuePropositions: [
        `Highly accessible, modern ${industry} solution customized for early adopters`,
        "Cost-effective alternative reducing barrier to entry by up to 40%",
        "Seamless digital onboarding and instant automation",
        "Transparent fee structure with no hidden charges"
      ],
      customerRelationships: [
        "Self-serve digital onboarding with embedded walkthroughs",
        "Dedicated customer success team for high-value accounts",
        "Active community forum for product updates and peer support",
        "Transparent feedback loops for feature requests"
      ],
      customerSegments: [
        `Tech-savvy young professionals and digital natives interested in ${industry}`,
        "Small & Medium Enterprises (SMEs) looking for digitization",
        "Early adopters experiencing high costs with incumbent solutions",
        "Niche micro-communities suffering from standard industry inefficiencies"
      ],
      keyResources: [
        "Proprietary software codebase & cloud architecture",
        "Domain experts, full-stack engineers, & growth marketers",
        "User behavioral dataset for personalization",
        "Initial cash reserves & brand reputation"
      ],
      channels: [
        "Inbound Content Marketing (SEO, guides, industry newsletters)",
        "Social Media Advertising (Meta, Google Search, LinkedIn)",
        "Strategic industry events, webinars, & partner networks",
        "Organic virality through referral discount loops"
      ],
      costStructure: [
        "Product development & cloud hosting costs (35% budget allocation)",
        "Customer acquisition & advertising costs (40% budget allocation)",
        "Core operational overhead, legal setup & server scaling (15% budget allocation)",
        "Miscellaneous contingency reserve (10% budget allocation)"
      ],
      revenueStreams: [
        "Tiered Subscription: Starter, Growth, and Enterprise plans",
        "Transactional: 2-3% transaction fee on transactions processed",
        "Premium Add-ons: Advanced reporting, analytical insights, & custom integrations",
        "Service Fee: Professional setup, training & enterprise support packages"
      ]
    },
    budgetPlanner: [
      { category: "Product Development & Tech Stack", amount: Math.round(budget * 0.35), details: "Core MVP creation, AWS/IBM Cloud infrastructure setup, software licenses, domain, SSL, database instances." },
      { category: "Marketing & Customer Acquisition", amount: Math.round(budget * 0.40), details: "Meta & Google Ads, search engine optimization (SEO), content marketing, promotional launch events." },
      { category: "Operations, Salaries & Setup", amount: Math.round(budget * 0.15), details: "Initial incorporation costs, hiring core interns/developers, office rental or remote collaboration tooling." },
      { category: "Legal & Regulatory Compliance", amount: Math.round(budget * 0.10), details: "Trademark filing, patent checks, lawyer retainer for co-founder agreements, GST registration, tax compliance." }
    ],
    gtmStrategy: [
      { phase: "Phase 1: Alpha & Beta Validation (Months 1-3)", action: "Build landing page to collect email leads. Launch closed beta for 100 select users. Refine MVP based on usage metrics and user interviews." },
      { phase: "Phase 2: Public Launch & Growth Engine (Months 4-6)", action: "Launch publicly on Product Hunt. Activate Google Search Ads and double-down on high-ranking content SEO. Initiate referral loops offering incentives for sharing." },
      { phase: "Phase 3: Scale & Enterprise Partnerships (Months 7-12)", action: "Introduce enterprise plans with customized SLAs. Hire regional sales leads to close larger clients. Form joint ventures with established platforms." }
    ],
    investorsAndSchemes: {
      schemes: [
        { name: "Startup India Seed Fund Scheme (SISFS)", description: "Provides up to INR 20 Lakhs as grant for proof of concept and validation, and INR 50 Lakhs for market commercialization.", application: "Apply online via the Startup India Portal with a pitch deck." },
        { name: "Section 80-IAC Tax Exemption", description: "DPIIT recognized startups are exempted from income tax for 3 consecutive financial years.", application: "Register on Startup India, get DPIIT recognition, then apply for 80-IAC exemption via the DIPP portal." },
        { name: "Credit Guarantee Scheme (CGSS)", description: "Allows startups to procure collateral-free loans up to INR 5 Crores from partner banks and NBFCs.", application: "Submit business blueprint to Scheduled Commercial Banks or SIDBI partner portals." }
      ],
      investors: [
        { name: "Blume Ventures (Early Stage)", description: "Tech-focused seed fund supporting tech-led startups in SaaS, Consumer, and Deep Tech.", contact: "Submit pitch deck directly via blume.vc/pitch" },
        { name: "Indian Angel Network (IAN)", description: "Global network of angels investing across diverse sectors with check sizes of $250k - $1M.", contact: "Register and apply on indianangelnetwork.com" },
        { name: "Antler India Pre-Seed Cohorts", description: "Cohort-based VC providing $150K+ in pre-seed funding along with co-founder matchmaking.", contact: "Apply through antler.co/india" }
      ]
    }
  };
}

// API Routes

// Document management: List documents in knowledge base
app.get('/api/documents', (req, res) => {
  try {
    const files = fs.readdirSync(KB_DIR);
    const documents = files.map(file => {
      const stats = fs.statSync(path.join(KB_DIR, file));
      const chunksCount = documentChunks.filter(c => c.source === file).length;
      return {
        filename: file,
        size: stats.size,
        lastModified: stats.mtime,
        chunksCount
      };
    });
    res.json({ success: true, documents });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Document management: Upload text document to knowledge base
app.post('/api/documents/upload', (req, res) => {
  const { filename, content } = req.body;
  if (!filename || !content) {
    return res.status(400).json({ success: false, error: 'Filename and content are required.' });
  }

  // Sanitize filename
  const safeFilename = filename.replace(/[^a-zA-Z0-9_.-]/g, '_');
  if (!safeFilename.endsWith('.txt')) {
    return res.status(400).json({ success: false, error: 'Only .txt files are supported currently.' });
  }

  try {
    const filePath = path.join(KB_DIR, safeFilename);
    fs.writeFileSync(filePath, content, 'utf-8');
    
    // Re-index RAG system
    indexKnowledgeBase();
    
    res.json({ 
      success: true, 
      message: `Document '${safeFilename}' successfully added and re-indexed.`,
      chunksCount: documentChunks.filter(c => c.source === safeFilename).length
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Document management: Delete text document from knowledge base
app.delete('/api/documents/:filename', (req, res) => {
  const filename = req.params.filename;
  try {
    const filePath = path.join(KB_DIR, filename);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, error: 'File not found.' });
    }
    fs.unlinkSync(filePath);
    indexKnowledgeBase();
    res.json({ success: true, message: `Document '${filename}' deleted.` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Main Endpoint: Generate Startup Blueprint using RAG + IBM Granite
app.post('/api/generate', async (req, res) => {
  const { idea, industry, budget, apiKey, projectId, region } = req.body;

  if (!idea || !industry || !budget) {
    return res.status(400).json({ success: false, error: 'Startup idea, industry, and budget are required.' });
  }

  // 1. Perform RAG Vector Search
  const searchResults = searchKnowledgeBase(`${idea} ${industry}`, 5);
  const contextText = searchResults.map(res => `[Source: ${res.chunk.source}]\n${res.chunk.content}`).join('\n\n');

  // Prepare response details for RAG tracing
  const ragSources = searchResults.map(res => ({
    filename: res.chunk.source,
    score: (res.score * 100).toFixed(1) + '%',
    snippet: res.chunk.content
  }));

  // 2. Decide: Live IBM Watsonx Granite or Mock Mode
  const useLiveGranite = apiKey && projectId;

  if (!useLiveGranite) {
    // Generate simulated blueprint using local RAG context
    console.log(`Generating simulated blueprint for: "${idea}"`);
    const mockData = getMockBlueprint(idea, industry, Number(budget), searchResults);
    return res.json({
      success: true,
      mode: 'mock',
      blueprint: mockData,
      ragSources
    });
  }

  // 3. Assemble prompt with RAG context
  const systemPrompt = `You are a professional Startup Incubator Director and Business Strategist.
Using the provided RAG Context (which contains real market, funding, legal, and government policies), create a comprehensive, highly customized Business Blueprint for the following startup idea.

STARTUP IDEA: "${idea}"
INDUSTRY: "${industry}"
ESTIMATED STARTUP BUDGET: $${budget}

RAG CONTEXT FROM KNOWLEDGE BASE:
${contextText}

Generate a valid JSON object matching the exact structure below. Do not output anything before or after the JSON.
Your JSON must contain detailed analysis specifically tailored to the idea and industry, integrating policies and insights from the RAG Context.

JSON Structure:
{
  "canvas": {
    "keyPartners": ["Partner 1", "Partner 2", "Partner 3", "Partner 4"],
    "keyActivities": ["Activity 1", "Activity 2", "Activity 3", "Activity 4"],
    "valuePropositions": ["Value Prop 1", "Value Prop 2", "Value Prop 3", "Value Prop 4"],
    "customerRelationships": ["Relationship 1", "Relationship 2", "Relationship 3", "Relationship 4"],
    "customerSegments": ["Segment 1", "Segment 2", "Segment 3", "Segment 4"],
    "keyResources": ["Resource 1", "Resource 2", "Resource 3", "Resource 4"],
    "channels": ["Channel 1", "Channel 2", "Channel 3", "Channel 4"],
    "costStructure": ["Cost Item 1", "Cost Item 2", "Cost Item 3", "Cost Item 4"],
    "revenueStreams": ["Revenue Stream 1", "Revenue Stream 2", "Revenue Stream 3", "Revenue Stream 4"]
  },
  "budgetPlanner": [
    { "category": "Product Development & Tech Stack", "amount": number, "details": "Specific tech cost breakdown tailored to budget and tech needs" },
    { "category": "Marketing & Customer Acquisition", "amount": number, "details": "Details on GTM channels and ad budgets" },
    { "category": "Operations, Salaries & Setup", "amount": number, "details": "Operations details" },
    { "category": "Legal & Regulatory Compliance", "amount": number, "details": "Specific schemes or registrations matching the context" }
  ],
  "gtmStrategy": [
    { "phase": "Phase 1: Alpha & Beta Validation (Months 1-3)", "action": "Specific validation action plan" },
    { "phase": "Phase 2: Public Launch & Growth Engine (Months 4-6)", "action": "Specific launch marketing plan" },
    { "phase": "Phase 3: Scale & Enterprise Partnerships (Months 7-12)", "action": "Specific growth scaling plan" }
  ],
  "investorsAndSchemes": {
    "schemes": [
      { "name": "Scheme Name", "description": "How it benefits the startup", "application": "How to apply" }
    ],
    "investors": [
      { "name": "Investor/Accelerator Name", "description": "Why they fit", "contact": "How to contact" }
    ]
  }
}`;

  try {
    console.log(`Requesting IBM Granite for startup: "${idea}"`);
    const iamToken = await getIAMToken(apiKey);
    const rawResult = await invokeGranite(systemPrompt, iamToken, projectId, region || 'us-south');
    
    // Clean up Granite's response to extract JSON (IBM Granite may wrap it in backticks)
    let jsonString = rawResult.trim();
    const jsonMatch = jsonString.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      jsonString = jsonMatch[0];
    }
    
    const parsedBlueprint = JSON.parse(jsonString);
    res.json({
      success: true,
      mode: 'granite',
      blueprint: parsedBlueprint,
      ragSources
    });
  } catch (error) {
    console.error('Granite generation failed:', error);
    // Fall back to Mock mode so user gets a seamless demo, but return the error context in API
    const mockData = getMockBlueprint(idea, industry, Number(budget), searchResults);
    res.json({
      success: true,
      mode: 'fallback-mock',
      error: error.message,
      blueprint: mockData,
      ragSources
    });
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    documentChunksCount: documentChunks.length,
    timestamp: new Date().toISOString()
  });
});

app.listen(PORT, () => {
  console.log(`Startup Blueprint Generator Server running at http://localhost:${PORT}`);
});

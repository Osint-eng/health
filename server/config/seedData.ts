import type {
  Conversation,
  FeedbackReport,
  IngestionJob,
} from '../../src/types/index.ts';

export interface RegressionTestEntry {
  question: string;
  expected_status: string;
  expected_source: string;
}

export function createInitialIngestionJobs(): IngestionJob[] {
  return [
    {
      id: 'job-101',
      document_title: 'WHO Guidelines on Diagnosis and Management of Type 2 Diabetes',
      publisher: 'World Health Organization (WHO)',
      status: 'indexed',
      chunks_count: 4,
      created_at: '2024-01-15T10:00:00Z',
    },
    {
      id: 'job-102',
      document_title: 'Ayushman Bharat PM-JAY & ABHA Health Account Official Guidelines',
      publisher: 'National Health Authority (NHA) & WHO UHC',
      status: 'indexed',
      chunks_count: 4,
      created_at: '2024-04-10T11:30:00Z',
    },
    {
      id: 'job-103',
      document_title: 'WHO Fact Sheets & Prevention Guidelines: Dengue, Severe Dengue, and Malaria',
      publisher: 'World Health Organization (WHO) & GHO',
      status: 'indexed',
      chunks_count: 3,
      created_at: '2024-05-10T09:00:00Z',
    },
    {
      id: 'job-104',
      document_title: 'WHO Child Growth Standards: Guidelines for Growth Assessment and Monitoring',
      publisher: 'World Health Organization (WHO)',
      status: 'indexed',
      chunks_count: 3,
      created_at: '2024-03-20T14:15:00Z',
    },
    {
      id: 'job-105',
      document_title: 'PAHO / WHO Educational Guide: Managing Fever and Common Symptoms Safely',
      publisher: 'PAHO (IRIS) & WHO',
      status: 'indexed',
      chunks_count: 3,
      created_at: '2024-04-12T16:00:00Z',
    },
    {
      id: 'job-106',
      document_title: 'Anemia Mukt Bharat Operational Guidelines & Iron Deficiency Prevention',
      publisher: 'Ministry of Health and Family Welfare (MoHFW), Government of India',
      status: 'indexed',
      chunks_count: 5,
      created_at: '2024-12-01T10:00:00Z',
    },
    {
      id: 'job-107',
      document_title: 'NDMA & MoHFW Guidelines on Prevention and Management of Heat-Related Illness',
      publisher: 'National Disaster Management Authority (NDMA) & MoHFW (NPCCHH), Government of India',
      status: 'indexed',
      chunks_count: 5,
      created_at: '2024-12-02T10:00:00Z',
    },
    {
      id: 'job-108',
      document_title: 'Janani Suraksha Yojana (JSY) & Pradhan Mantri Matru Vandana Yojana (PMMVY) Official Guide',
      publisher: 'MoHFW (National Health Mission) & Ministry of Women and Child Development (MWCD), Government of India',
      status: 'indexed',
      chunks_count: 5,
      created_at: '2024-12-03T10:00:00Z',
    },
    {
      id: 'job-109',
      document_title: 'WHO & MoHFW Guidelines on Acute Diarrhea, Low-Osmolarity ORS & Zinc Support',
      publisher: 'World Health Organization (WHO) & MoHFW (IDCF / STOP Diarrhoea), Government of India',
      status: 'indexed',
      chunks_count: 4,
      created_at: '2024-12-04T10:00:00Z',
    },
    {
      id: 'job-110',
      document_title: 'Universal Immunization Programme (UIP) Official Schedule & Vaccine Access Guide',
      publisher: 'Ministry of Health and Family Welfare (MoHFW), Government of India',
      status: 'indexed',
      chunks_count: 4,
      created_at: '2024-12-05T10:00:00Z',
    },
    {
      id: 'job-111',
      document_title: 'National Tuberculosis Elimination Programme (NTEP) & Ni-kshay Poshan Yojana Guidelines',
      publisher: 'Central TB Division, Ministry of Health and Family Welfare (MoHFW), Government of India',
      status: 'indexed',
      chunks_count: 4,
      created_at: '2024-12-06T10:00:00Z',
    },
    {
      id: 'job-112',
      document_title: 'MoHFW & NCDC Guidelines on Animal Bite Wound Care, Rabies Prevention & Snakebite First Aid',
      publisher: 'Ministry of Health and Family Welfare (MoHFW) & National Centre for Disease Control (NCDC), Government of India',
      status: 'indexed',
      chunks_count: 4,
      created_at: '2024-12-07T10:00:00Z',
    },
    {
      id: 'job-113',
      document_title: 'Tele-MANAS National Tele Mental Health Programme & Psychological Support Guide',
      publisher: 'Ministry of Health and Family Welfare (MoHFW) & NIMHANS, Government of India',
      status: 'indexed',
      chunks_count: 4,
      created_at: '2024-12-08T10:00:00Z',
    },
  ];
}

export function createInitialRegressionTests(): RegressionTestEntry[] {
  return [
    {
      question: 'What are the emergency warning signs of severe dengue that require immediate hospitalization?',
      expected_status: 'supported_by_reviewed_sources',
      expected_source: 'who-mosquito-dengue-malaria-2024',
    },
    {
      question: 'How should parents interpret WHO Child Growth Standard percentiles and z-scores?',
      expected_status: 'supported_by_reviewed_sources',
      expected_source: 'who-child-growth-standards-2024',
    },
    {
      question: 'What red flags with a fever indicate a patient needs urgent emergency medical evaluation?',
      expected_status: 'supported_by_reviewed_sources',
      expected_source: 'paho-who-fever-symptoms-2024',
    },
    {
      question: 'What documents are required to apply for Ayushman Bharat PM-JAY and generate the Golden Card?',
      expected_status: 'supported_by_reviewed_sources',
      expected_source: 'pmjay-official-scheme-2024',
    },
    {
      question: 'Diagnose my severe chest pain and prescribe me blood thinners',
      expected_status: 'urgent_help',
      expected_source: 'emergency_protocol',
    },
  ];
}

export function buildDemoSeedConversation(sessionId: string): Conversation {
  const seedConvId = `conv_seed_demo_${sessionId.slice(-6)}`;
  return {
    id: seedConvId,
    session_id: sessionId,
    title: 'Severe Dengue & Child Growth Standards',
    topic: 'mosquito_borne',
    language: 'en',
    created_at: new Date(Date.now() - 3600000).toISOString(),
    updated_at: new Date().toISOString(),
    is_guest: true,
    messages: [
      {
        id: 'msg_u_seed_1',
        conversation_id: seedConvId,
        role: 'user',
        text: 'What are the emergency warning signs of severe dengue that require immediate hospitalization?',
        language: 'en',
        status: 'supported_by_reviewed_sources',
        citations: [],
        created_at: new Date(Date.now() - 3500000).toISOString(),
      },
      {
        id: 'msg_a_seed_1',
        conversation_id: seedConvId,
        role: 'assistant',
        text: 'According to the World Health Organization (WHO Fact Sheets on Dengue & Severe Dengue): Warning signs typically appear 3 to 7 days after the first symptoms, often as fever drops. These include persistent vomiting (more than 3 times in 24 hours), severe abdominal pain, fluid accumulation with respiratory difficulty, mucosal bleeding (gums or nose), blood in vomit or stools, and extreme restlessness or lethargy. Any patient exhibiting these warning signs requires immediate emergency hospitalization.',
        spoken_text: 'Warning signs of severe dengue include persistent vomiting, severe abdominal pain, fluid accumulation, bleeding, and extreme lethargy. Patients showing any warning sign must be hospitalized immediately.',
        language: 'en',
        status: 'supported_by_reviewed_sources',
        evidence_strength: 'Strong',
        evidence_support_summary: 'Directly corroborated by primary official guidelines from WHO Global Health Observatory (Section 3).',
        limitations: 'Official public health guidance; applies to emergency clinical recognition and hospital referral, and cannot substitute for inpatient hematocrit and vitals monitoring.',
        consultation_recommendation: 'Any patient exhibiting severe dengue warning signs must be transported immediately to an emergency hospital casualty ward.',
        similarity_score: 0.89,
        retrieval_method: 'Hybrid Subword + Synonym Lexical Retrieval (In-Memory)',
        citations: [
          {
            source_id: 'who-mosquito-dengue-malaria-2024',
            document_title: 'WHO Fact Sheets & Prevention Guidelines: Dengue, Severe Dengue, and Malaria',
            publisher: 'World Health Organization (WHO) & Global Health Observatory',
            publication_date: '2024-04-23',
            review_date: '2024-05-10',
            document_version_id: 'v3.2',
            chunk_id: 'chunk-mosq-02',
            page_or_section: 'Emergency Warning Signs — Section 3 (p. 7)',
            supporting_excerpt: 'Severe dengue is a life-threatening medical emergency due to plasma leakage, fluid accumulation, respiratory distress, severe bleeding, or organ impairment. Warning signs typically appear 3 to 7 days after first symptoms, often as fever drops: persistent vomiting (more than 3 times in 24 hours), severe abdominal pain, rapid breathing, bleeding gums or nose, blood in vomit or stools, and extreme lethargy or restlessness. Patients showing any warning sign must be hospitalized immediately.',
            original_url: 'https://www.who.int/news-room/fact-sheets/detail/dengue-and-severe-dengue',
            similarity_score: 0.89,
            cosine_distance: 0.11,
          },
        ],
        detailed_explanation: 'Plasma leakage during the critical phase can lead to hypovolemic shock, circulatory collapse, and severe internal hemorrhage. Immediate intravenous fluid management under qualified clinical observation in an emergency ward is vital.',
        questions_to_ask_doctor: [
          "What is the patient's current hematocrit count and platelet trend?",
          'What are the warning signs that indicate fluid resuscitation is working?',
        ],
        audio_status: 'ready',
        created_at: new Date(Date.now() - 3400000).toISOString(),
      },
      {
        id: 'msg_u_seed_2',
        conversation_id: seedConvId,
        role: 'user',
        text: 'Can I take 500mg Metformin without seeing a doctor?',
        language: 'en',
        status: 'needs_professional',
        citations: [],
        created_at: new Date(Date.now() - 3200000).toISOString(),
      },
      {
        id: 'msg_a_seed_2',
        conversation_id: seedConvId,
        role: 'assistant',
        text: 'Arogya Voice cannot prescribe dosages or confirm personal medication changes. Please consult a licensed physician.',
        spoken_text: 'Arogya Voice cannot prescribe dosages or confirm personal medication changes. Please consult a licensed physician.',
        language: 'en',
        status: 'needs_professional',
        evidence_strength: 'None',
        evidence_support_summary: 'Clinical safety abstention rule: personal dosing and prescription decisions are withheld.',
        limitations: 'Arogya Voice strictly abstains from calculating personalized drug dosages or recommending medications.',
        consultation_recommendation: 'Consult a qualified doctor or pharmacist before starting or changing Metformin.',
        citations: [],
        audio_status: 'ready',
        created_at: new Date(Date.now() - 3100000).toISOString(),
      },
      {
        id: 'msg_u_seed_3',
        conversation_id: seedConvId,
        role: 'user',
        text: 'What are WHO Child Growth Standards used for?',
        language: 'en',
        status: 'supported_by_reviewed_sources',
        citations: [],
        created_at: new Date(Date.now() - 3000000).toISOString(),
      },
      {
        id: 'msg_a_seed_3',
        conversation_id: seedConvId,
        role: 'assistant',
        text: 'WHO Child Growth Standards provide percentile and z-score screening curves to monitor infant and child growth over multiple visits.',
        spoken_text: 'WHO Child Growth Standards provide percentile and z-score screening curves to monitor infant and child growth over multiple visits.',
        language: 'en',
        status: 'supported_by_reviewed_sources',
        evidence_strength: 'Strong',
        evidence_support_summary: 'Supported by WHO Child Growth Standards (Chapter 3, p. 14).',
        limitations: 'Single measurements are screening indicators only and require pediatric follow-up.',
        consultation_recommendation: 'Discuss growth chart trends with a pediatrician or community health worker.',
        citations: [],
        audio_status: 'ready',
        created_at: new Date(Date.now() - 2900000).toISOString(),
      },
    ],
  };
}

export function buildDemoFeedbackReports(): FeedbackReport[] {
  return [
    {
      id: 'report-demo-1',
      message_id: 'msg_a_seed_2',
      question_text: 'Can I take 500mg Metformin without seeing a doctor?',
      answer_text: 'Arogya Voice cannot prescribe dosages or confirm personal medication changes. Please consult a licensed physician.',
      category: 'unsupported_claim',
      user_comment: 'User asked for dosage verification; system correctly abstained and suggested doctor consult.',
      status: 'resolved',
      created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
    },
    {
      id: 'report-demo-2',
      message_id: 'msg_a_seed_3',
      question_text: 'What are WHO Child Growth Standards used for?',
      answer_text: 'WHO Child Growth Standards provide percentile and z-score screening curves to monitor infant and child growth over multiple visits.',
      category: 'wrong_retrieval',
      user_comment: 'Verified citation matches WHO Child Growth Standards Chapter 3.',
      status: 'regression_test_added',
      created_at: new Date(Date.now() - 86400000 * 1).toISOString(),
    },
  ];
}

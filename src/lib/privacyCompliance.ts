export const PRIVACY_CONSENT_STORAGE_KEY = 'wzzm_privacy_consent_v1';
export const COOKIE_LEGACY_KEY = 'wzzm_cookies_accepted';
export const PRIVACY_POLICY_VERSION = '2026.1-LGPD-MCI-UE';

export interface PrivacyConsentPreferences {
  essential: true;
  preferences: boolean;
  externalIntegrations: boolean;
  policyVersion: string;
  updatedAt: string;
}

export const PRIVACY_LEGAL_METADATA = {
  siteName: 'Wiki Desktop',
  policyVersion: PRIVACY_POLICY_VERSION,
  dpoName: 'Encarregado de Proteção de Dados (DPO) — WazzimaGiygg',
  dpoEmail: 'pedrohenriquecardonaperes@gmail.com',
  retentionMonths: 6,
  laws: {
    lgpd: 'LGPD — Lei nº 13.709/2018 (Brasil)',
    marcoCivil: 'Marco Civil da Internet — Lei nº 12.965/2014 e Decreto nº 8.771/2016',
    gdpr: 'RGPD / GDPR — Regulamento (UE) 2016/679',
    ePrivacy: 'Diretiva ePrivacy — 2002/58/CE (modificada por 2009/136/CE)',
    dsa: 'Digital Services Act (DSA) — Regulamento (UE) 2022/2065',
    nis2: 'Diretiva NIS2 — (UE) 2022/2555',
  },
} as const;

export const LGPD_MCI_MATRIX = [
  {
    norm: 'LGPD · Art. 7º e 8º',
    topic: 'Base legal e consentimento',
    implementation:
      'Login Google explícito para acesso à conta e painel de consentimento granular (essenciais separados de preferências e integrações externas).',
  },
  {
    norm: 'LGPD · Art. 6º (III)',
    topic: 'Minimização de dados',
    implementation:
      'Perfis públicos não expõem e-mail ou endereço IP. Dados privados (e-mail, tema, papel de parede, vigias) ficam isolados em privateUsers/{uid}.',
  },
  {
    norm: 'LGPD · Art. 18',
    topic: 'Direitos do titular (acesso, portabilidade, correção, eliminação)',
    implementation:
      'Exportação imediata em JSON na aba "Meus Dados", edição direta de perfil público, revogação de consentimento e canal direto com o DPO.',
  },
  {
    norm: 'Marco Civil · Art. 15 e Decreto 8.771/2016',
    topic: 'Guarda de registros por 6 meses',
    implementation:
      'Registro técnico de alterações e auditoria sob acesso controlado e retenção de referência de 6 meses, sem exposição pública de endereços IP.',
  },
  {
    norm: 'Marco Civil · Art. 7º e 10',
    topic: 'Inviolabilidade e privacidade',
    implementation:
      'Regras granulares no Firebase Firestore impedem leitura cruzada de dados privados, notificações e rascunhos entre usuários distintos.',
  },
] as const;

export const EU_COMPLIANCE_MATRIX = [
  {
    norm: 'RGPD / GDPR (UE) 2016/679',
    scope: 'Arts. 5º, 6º, 12–22, 25 e 32',
    implementation:
      'Privacy by Design (separação publicUsers/privateUsers), transparência de bases legais, portabilidade de dados em formato legível por máquina (JSON) e direito ao esquecimento / retificação via DPO.',
  },
  {
    norm: 'Diretiva ePrivacy (2002/58/CE)',
    scope: 'Art. 5º(3) — Cookies e armazenamento local',
    implementation:
      'Banner inicial permite recusar recursos opcionais ("Apenas essenciais"), personalizar individualmente preferências e integrações externas ou revogar o consentimento a qualquer momento.',
  },
  {
    norm: 'Digital Services Act — DSA (UE) 2022/2065',
    scope: 'Arts. 14–17 — Moderação e transparência',
    implementation:
      'Histórico público de revisões em cada verbete, identificação clara de proteção administrativa de páginas e canal direto para denúncia ou contestação de conteúdo.',
  },
  {
    norm: 'Diretiva NIS2 (UE) 2022/2555',
    scope: 'Art. 21 — Segurança e resiliência',
    implementation:
      'Autenticação obrigatória para entrada, validação em memória de todas as extensões antes da inicialização do sistema e captura global de falhas com relatório técnico copiável.',
  },
] as const;

export function getStoredPrivacyConsent(): PrivacyConsentPreferences | null {
  try {
    const raw = window.localStorage.getItem(PRIVACY_CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PrivacyConsentPreferences>;
    if (
      parsed &&
      parsed.essential === true &&
      typeof parsed.preferences === 'boolean' &&
      typeof parsed.externalIntegrations === 'boolean' &&
      typeof parsed.policyVersion === 'string' &&
      typeof parsed.updatedAt === 'string'
    ) {
      return parsed as PrivacyConsentPreferences;
    }
    return null;
  } catch {
    return null;
  }
}

export function savePrivacyConsent(input: {
  preferences: boolean;
  externalIntegrations: boolean;
}): PrivacyConsentPreferences {
  const record: PrivacyConsentPreferences = {
    essential: true,
    preferences: input.preferences,
    externalIntegrations: input.externalIntegrations,
    policyVersion: PRIVACY_POLICY_VERSION,
    updatedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(PRIVACY_CONSENT_STORAGE_KEY, JSON.stringify(record));
    window.localStorage.setItem(COOKIE_LEGACY_KEY, 'true');
  } catch {
    // Ignore storage quota errors
  }
  return record;
}

export function revokePrivacyConsent(): void {
  try {
    window.localStorage.removeItem(PRIVACY_CONSENT_STORAGE_KEY);
    window.localStorage.removeItem(COOKIE_LEGACY_KEY);
  } catch {
    // Ignore storage quota errors
  }
}

export function downloadJsonFile(fileName: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

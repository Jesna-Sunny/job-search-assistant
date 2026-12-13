// Deterministic skill detection. Used to (1) suggest skills found in the CV and
// (2) later, compute keyword matches against job descriptions without any AI.

export type SkillCategory =
  | "Languages"
  | "Frontend"
  | "Backend"
  | "Databases"
  | "Cloud & DevOps"
  | "Security & Networking"
  | "AI & Data"
  | "Tools & Practices";

export interface SkillDef {
  name: string;
  category: SkillCategory;
  aliases?: string[];
  /** Match case-sensitively (for short or ambiguous names). */
  caseSensitive?: boolean;
}

export const SKILLS: SkillDef[] = [
  // Languages
  { name: "Python", category: "Languages" },
  { name: "JavaScript", category: "Languages", aliases: ["JS", "ECMAScript"], caseSensitive: false },
  { name: "TypeScript", category: "Languages", aliases: ["TS"] },
  { name: "Java", category: "Languages", caseSensitive: true },
  { name: "C++", category: "Languages", aliases: ["CPP"] },
  { name: "C#", category: "Languages", aliases: ["C Sharp"] },
  { name: "C", category: "Languages", caseSensitive: true },
  { name: "Go", category: "Languages", aliases: ["Golang"], caseSensitive: true },
  { name: "Rust", category: "Languages", caseSensitive: true },
  { name: "Kotlin", category: "Languages" },
  { name: "PHP", category: "Languages" },
  { name: "Ruby", category: "Languages", caseSensitive: true },
  { name: "Bash", category: "Languages", aliases: ["Shell scripting", "shell script"] },
  { name: "PowerShell", category: "Languages" },
  { name: "SQL", category: "Languages" },
  { name: "HTML", category: "Frontend", aliases: ["HTML5"] },
  { name: "CSS", category: "Frontend", aliases: ["CSS3"] },
  // Frontend
  { name: "Angular", category: "Frontend", aliases: ["AngularJS"] },
  { name: "React", category: "Frontend", aliases: ["React.js", "ReactJS"] },
  { name: "Vue.js", category: "Frontend", aliases: ["Vue", "VueJS"] },
  { name: "Next.js", category: "Frontend", aliases: ["NextJS"] },
  { name: "Tailwind CSS", category: "Frontend", aliases: ["Tailwind"] },
  { name: "Bootstrap", category: "Frontend" },
  { name: "RxJS", category: "Frontend" },
  // Backend
  { name: "Node.js", category: "Backend", aliases: ["NodeJS"] },
  { name: "Express", category: "Backend", aliases: ["Express.js", "ExpressJS"], caseSensitive: true },
  { name: "Django", category: "Backend" },
  { name: "Flask", category: "Backend" },
  { name: "FastAPI", category: "Backend" },
  { name: "Spring Boot", category: "Backend", aliases: ["Spring Framework"] },
  { name: ".NET", category: "Backend", aliases: ["dotnet", "ASP.NET"] },
  { name: "REST APIs", category: "Backend", aliases: ["REST", "RESTful", "REST API"] },
  { name: "GraphQL", category: "Backend" },
  { name: "Microservices", category: "Backend", aliases: ["microservice"] },
  // Databases
  { name: "PostgreSQL", category: "Databases", aliases: ["Postgres"] },
  { name: "MySQL", category: "Databases" },
  { name: "MongoDB", category: "Databases", aliases: ["Mongo"] },
  { name: "SQLite", category: "Databases" },
  { name: "Redis", category: "Databases" },
  { name: "Microsoft SQL Server", category: "Databases", aliases: ["MSSQL", "SQL Server"] },
  // Cloud & DevOps
  { name: "AWS", category: "Cloud & DevOps", aliases: ["Amazon Web Services"] },
  { name: "Azure", category: "Cloud & DevOps", aliases: ["Microsoft Azure"] },
  { name: "Google Cloud", category: "Cloud & DevOps", aliases: ["GCP"] },
  { name: "Docker", category: "Cloud & DevOps" },
  { name: "Kubernetes", category: "Cloud & DevOps", aliases: ["K8s"] },
  { name: "Terraform", category: "Cloud & DevOps" },
  { name: "CI/CD", category: "Cloud & DevOps", aliases: ["continuous integration", "continuous delivery", "continuous deployment"] },
  { name: "GitHub Actions", category: "Cloud & DevOps" },
  { name: "Jenkins", category: "Cloud & DevOps" },
  { name: "Linux", category: "Cloud & DevOps", aliases: ["Ubuntu", "Debian", "Red Hat", "RHEL", "Kali Linux"] },
  { name: "Windows Server", category: "Cloud & DevOps" },
  // Security & Networking
  { name: "Network Forensics", category: "Security & Networking" },
  { name: "Digital Forensics", category: "Security & Networking", aliases: ["computer forensics"] },
  { name: "Cybersecurity", category: "Security & Networking", aliases: ["cyber security", "information security", "InfoSec", "IT security"] },
  { name: "Network Security", category: "Security & Networking" },
  { name: "TCP/IP", category: "Security & Networking", aliases: ["TCP", "IP networking"] },
  { name: "Networking", category: "Security & Networking", aliases: ["computer networks", "network protocols"] },
  { name: "Wireshark", category: "Security & Networking" },
  { name: "Nmap", category: "Security & Networking" },
  { name: "Snort", category: "Security & Networking" },
  { name: "Suricata", category: "Security & Networking" },
  { name: "Zeek", category: "Security & Networking", aliases: ["Bro IDS"] },
  { name: "Metasploit", category: "Security & Networking" },
  { name: "Burp Suite", category: "Security & Networking" },
  { name: "SIEM", category: "Security & Networking" },
  { name: "Splunk", category: "Security & Networking" },
  { name: "ELK Stack", category: "Security & Networking", aliases: ["Elasticsearch", "Kibana", "Logstash"] },
  { name: "IDS/IPS", category: "Security & Networking", aliases: ["intrusion detection", "intrusion prevention", "IDS", "IPS"] },
  { name: "Firewalls", category: "Security & Networking", aliases: ["firewall"] },
  { name: "Penetration Testing", category: "Security & Networking", aliases: ["pentesting", "pen testing", "ethical hacking"] },
  { name: "Vulnerability Assessment", category: "Security & Networking", aliases: ["vulnerability scanning", "vulnerability management"] },
  { name: "Incident Response", category: "Security & Networking" },
  { name: "OWASP", category: "Security & Networking", aliases: ["OWASP Top 10"] },
  { name: "Cryptography", category: "Security & Networking", aliases: ["encryption"] },
  { name: "VPN", category: "Security & Networking" },
  { name: "ISO 27001", category: "Security & Networking", aliases: ["ISO/IEC 27001"] },
  { name: "NIST", category: "Security & Networking", aliases: ["NIST CSF"] },
  { name: "GDPR", category: "Security & Networking" },
  { name: "Malware Analysis", category: "Security & Networking" },
  { name: "Cisco", category: "Security & Networking", aliases: ["CCNA"] },
  // AI & Data
  { name: "Machine Learning", category: "AI & Data", aliases: ["ML"] },
  { name: "Deep Learning", category: "AI & Data" },
  { name: "Artificial Intelligence", category: "AI & Data", aliases: ["AI"] },
  { name: "LLMs", category: "AI & Data", aliases: ["LLM", "large language models", "generative AI", "GenAI"] },
  { name: "NLP", category: "AI & Data", aliases: ["natural language processing"] },
  { name: "TensorFlow", category: "AI & Data" },
  { name: "PyTorch", category: "AI & Data" },
  { name: "scikit-learn", category: "AI & Data", aliases: ["sklearn"] },
  { name: "Pandas", category: "AI & Data" },
  { name: "NumPy", category: "AI & Data" },
  { name: "Data Analysis", category: "AI & Data", aliases: ["data analytics"] },
  // Tools & Practices
  { name: "Git", category: "Tools & Practices", caseSensitive: false },
  { name: "GitHub", category: "Tools & Practices" },
  { name: "GitLab", category: "Tools & Practices" },
  { name: "Jira", category: "Tools & Practices" },
  { name: "Agile", category: "Tools & Practices", aliases: ["Scrum", "Kanban"] },
  { name: "Unit Testing", category: "Tools & Practices", aliases: ["unit tests", "pytest", "Jest", "JUnit", "Jasmine", "Karma"] },
  { name: "Test Automation", category: "Tools & Practices", aliases: ["Selenium", "Cypress", "Playwright"] },
  { name: "OOP", category: "Tools & Practices", aliases: ["object-oriented programming", "object oriented programming"] },
  { name: "Data Structures & Algorithms", category: "Tools & Practices", aliases: ["data structures", "algorithms"] },
  { name: "Figma", category: "Tools & Practices" },
  { name: "Postman", category: "Tools & Practices" },
  { name: "VS Code", category: "Tools & Practices", aliases: ["Visual Studio Code"] },
];

const SKILL_BY_NAME = new Map(SKILLS.map((s) => [s.name.toLowerCase(), s]));

export function findSkillDef(name: string): SkillDef | undefined {
  return SKILL_BY_NAME.get(name.trim().toLowerCase());
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

/**
 * Builds a matcher that treats letters, digits, "+", "#" as part of a word, so
 * "Java" does not match "JavaScript" and "C" does not match "C++" or "C#".
 * A "." is allowed right after a term (end of sentence) but not before it.
 */
function buildMatcher(term: string, caseSensitive: boolean): RegExp {
  const body = escapeRegex(term).replace(/\s+/g, "\\s+");
  return new RegExp(
    `(?<![A-Za-z0-9+#.\\-])${body}(?![A-Za-z0-9+#]|\\.[A-Za-z0-9])`,
    caseSensitive ? "" : "i",
  );
}

const MATCHERS: { def: SkillDef; regexes: RegExp[] }[] = SKILLS.map((def) => {
  const terms = [def.name, ...(def.aliases ?? [])];
  return {
    def,
    regexes: terms.map((t) =>
      // Very short terms (<=2 chars) are always case-sensitive to avoid false hits like "go" or "ts".
      buildMatcher(t, def.caseSensitive ?? t.replace(/[^A-Za-z]/g, "").length <= 2),
    ),
  };
});

/** Returns the canonical names of all known skills that appear in the text. */
export function detectSkills(text: string): string[] {
  const found: string[] = [];
  for (const { def, regexes } of MATCHERS) {
    if (regexes.some((r) => r.test(text))) found.push(def.name);
  }
  return found;
}

/** True if the given skill (canonical or free-text) appears in the text. */
export function textMentionsSkill(text: string, skill: string): boolean {
  const def = findSkillDef(skill);
  if (def) {
    const m = MATCHERS.find((x) => x.def === def)!;
    return m.regexes.some((r) => r.test(text));
  }
  return buildMatcher(skill.trim(), false).test(text);
}

export function categoryOf(skill: string): SkillCategory | "Other" {
  return findSkillDef(skill)?.category ?? "Other";
}

import { describe, expect, it } from "vitest";
import { detectSkills, textMentionsSkill } from "@/lib/skills";

describe("detectSkills", () => {
  it("finds skills by name and alias", () => {
    const text = "Built apps with Angular and TypeScript. Used Postgres and Wireshark. Master's in Network Forensics.";
    const found = detectSkills(text);
    expect(found).toEqual(expect.arrayContaining(["Angular", "TypeScript", "PostgreSQL", "Wireshark", "Network Forensics"]));
  });
  it("does not confuse Java with JavaScript", () => {
    expect(detectSkills("Experienced with JavaScript")).not.toContain("Java");
    expect(detectSkills("Experienced with Java and Spring Boot")).toContain("Java");
  });
  it("does not confuse C with C++ or C#", () => {
    const found = detectSkills("Wrote C++ and C# code");
    expect(found).toContain("C++");
    expect(found).toContain("C#");
    expect(found).not.toContain("C");
  });
  it("does not match common words as languages", () => {
    const found = detectSkills("I like to go hiking. Node in a network. Spring 2023 semester.");
    expect(found).not.toContain("Go");
    expect(found).not.toContain("Node.js");
    expect(found).not.toContain("Spring Boot");
  });
  it("matches at the end of a sentence", () => {
    expect(detectSkills("My main language is Python.")).toContain("Python");
    expect(detectSkills("Frontend in React.")).toContain("React");
  });
  it("does not match a skill inside another word", () => {
    expect(detectSkills("Expressed interest in reactive systems")).not.toContain("React");
  });
});

describe("textMentionsSkill", () => {
  it("handles known and free-text skills", () => {
    expect(textMentionsSkill("Worked with K8s clusters", "Kubernetes")).toBe(true);
    expect(textMentionsSkill("Uses Ansible daily", "Ansible")).toBe(true);
    expect(textMentionsSkill("Uses Puppet", "Ansible")).toBe(false);
  });
});

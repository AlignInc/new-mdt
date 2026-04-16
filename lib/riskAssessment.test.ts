import { describe, expect, it } from 'vitest';
import { assessRiskLevel } from './riskAssessment';
import { RISK_ASSESSMENT_CONFIG } from './riskConfig';

describe('assessRiskLevel', () => {
  it('对低风险输入返回低风险等级', () => {
    const result = assessRiskLevel({
      progressNote:
        '患者女，35岁，拟行腹腔镜胆囊切除术。既往体健，无高血压、糖尿病病史，心肺功能可，生命体征平稳。',
      preopSummary:
        '术前血常规、生化、凝血功能未见明显异常，ASA I级，影像提示胆囊结石伴慢性胆囊炎。',
      surgeryName: '腹腔镜胆囊切除术',
    });

    expect(result.level).toBe('低');
    expect(result.score).toBeLessThan(35);
    expect(result.reasons).toContain('ASA I级');
  });

  it('对存在合并症与围术期波动风险的输入返回中风险等级', () => {
    const result = assessRiskLevel({
      progressNote:
        '患者男，61岁，拟行腹腔镜右半结肠切除术。既往有高血压、2型糖尿病病史，术前评估心肺功能尚可。',
      preopSummary:
        'HbA1c 7.6%，ASA II级，需关注围术期血糖波动与血压管理，未见明确远处转移。',
      surgeryName: '腹腔镜右半结肠切除术',
    });

    expect(result.level).toBe('中');
    expect(result.score).toBeGreaterThanOrEqual(35);
    expect(result.score).toBeLessThan(70);
    expect(result.reasons).toEqual(expect.arrayContaining(['高血压', '糖尿病', 'ASA II级']));
  });

  it('对高龄、高 ASA 和高危并发症输入返回高风险等级', () => {
    const result = assessRiskLevel({
      progressNote:
        '患者男，78岁，拟行胰十二指肠切除术。合并高血压、糖尿病及冠心病，麻醉评估 ASA III级。',
      preopSummary:
        '总胆红素 280μmol/L，HbA1c 8.4%，提示黄疸与血糖控制欠佳。讨论中重点提示术中大出血、胰瘘、ICU监护及围术期并发症风险。',
      surgeryName: '胰十二指肠切除术',
    });

    expect(result.level).toBe('高');
    expect(result.score).toBeGreaterThanOrEqual(70);
    expect(result.reasons).toEqual(
      expect.arrayContaining(['高龄', 'ASA III级及以上', '高血压', '糖尿病', '术中大出血风险', '复杂高危术式']),
    );
  });

  it('暴露院内可调阈值与科室场景配置', () => {
    expect(RISK_ASSESSMENT_CONFIG.defaultThresholds).toEqual({
      medium: 35,
      high: 70,
    });
    expect(
      RISK_ASSESSMENT_CONFIG.scenarios.some((scenario) => scenario.departmentKeywords.includes('神经外科')),
    ).toBe(true);
  });

  it('在神经外科场景下命中特有关键词规则', () => {
    const result = assessRiskLevel({
      physicianDepartment: '神经外科',
      progressNote:
        '患者女，42岁，拟行经鼻蝶入路垂体腺瘤切除术。肿瘤压迫视交叉，存在视力下降与视野缺损。',
      preopSummary:
        'ASA II级，讨论提示脑脊液漏、尿崩及血钠波动风险，术后需严密复查电解质与尿量。',
      surgeryName: '经鼻蝶入路垂体腺瘤切除术',
    });

    expect(result.reasons).toEqual(
      expect.arrayContaining(['视路/颅压风险', '神经内分泌波动风险']),
    );
  });
});

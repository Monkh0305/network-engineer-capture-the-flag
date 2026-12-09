import React from 'react';
import { BookOpen, Check, FlaskConical, TriangleAlert } from 'lucide-react';
import { materialUrl } from '../../content/learning/curriculum';
import type { Module01Block, Module01Source } from '../../content/learning/module01ExpandedContent';

type Language = 'th' | 'en';

export const Module01ProvenanceBadge: React.FC<{
  kind: Module01Block['kind'];
  language: Language;
}> = ({ kind, language }) => {
  const source = kind === 'source';
  return (
    <span className={`module01-provenance ${source ? 'is-source' : 'is-example'}`}>
      {source ? <BookOpen aria-hidden="true" /> : <FlaskConical aria-hidden="true" />}
      {source
        ? (language === 'th' ? 'ข้อมูลจากเอกสาร' : 'Source-derived content')
        : (language === 'th' ? 'ตัวอย่างเพื่อการเรียนรู้' : 'Educational example')}
    </span>
  );
};

export const Module01CommonMistake: React.FC<{
  language: Language;
  children: React.ReactNode;
}> = ({ language, children }) => (
  <aside className="module01-note" aria-label={language === 'th' ? 'จุดที่มักพลาด' : 'Common Mistake'}>
    <TriangleAlert aria-hidden="true" />
    <div>
      <strong>{language === 'th' ? 'จุดที่มักพลาด' : 'Common Mistake'}</strong>
      <p>{children}</p>
    </div>
  </aside>
);

export const Module01Remember: React.FC<{
  language: Language;
  items: Array<{ th: string; en: string }>;
}> = ({ language, items }) => (
  <section className="module01-remember" aria-label={language === 'th' ? 'สิ่งที่ควรจำ' : 'What to Remember'}>
    <h3>{language === 'th' ? 'สิ่งที่ควรจำ' : 'What to Remember'}</h3>
    <ul>
      {items.map((item) => (
        <li key={item.en}><Check aria-hidden="true" />{item[language]}</li>
      ))}
    </ul>
  </section>
);

export const Module01SourceFooter: React.FC<{
  language: Language;
  sources: Module01Source[];
}> = ({ language, sources }) => (
  <footer className="module01-sources">
    <div className="module01-source-heading">
      <BookOpen aria-hidden="true" />
      <strong>{language === 'th' ? 'แหล่งที่มาของเนื้อหา' : 'Content source'}</strong>
    </div>
    <div className="module01-source-list">
      {sources.map((source) => (
        <dl key={`${source.document}-${source.pages}`}>
          <div>
            <dt>{language === 'th' ? 'เอกสาร' : 'Document'}</dt>
            <dd><a href={materialUrl(source.document)} target="_blank" rel="noreferrer">{source.document}</a></dd>
          </div>
          <div>
            <dt>{language === 'th' ? 'หัวข้อที่เกี่ยวข้อง' : 'Relevant topic'}</dt>
            <dd>{source.topic[language]}</dd>
          </div>
          <div>
            <dt>{language === 'th' ? 'หน้า' : 'Pages'}</dt>
            <dd className="module01-source-pages">{source.pages}</dd>
          </div>
        </dl>
      ))}
    </div>
  </footer>
);

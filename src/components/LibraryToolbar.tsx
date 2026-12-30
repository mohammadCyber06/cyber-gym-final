import { useI18n, type Key } from '../i18n';
import { CATEGORIES } from '../lib/data';
import { Icon } from './Icon';

export function LibraryToolbar({
  query,
  category,
  placeholder,
  onQuery,
  onCategory,
}: {
  query: string;
  category: string;
  placeholder: Key;
  onQuery: (v: string) => void;
  onCategory: (v: string) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="library-toolbar">
      <div className="search">
        <Icon name="search" />
        <input id="machine-search" dir="auto" aria-label={t('common.search')} placeholder={t(placeholder)} value={query} onChange={(e) => onQuery(e.target.value)} />
        {query && (
          <button type="button" className="clear-search" aria-label={t('common.clear')} onClick={() => onQuery('')}>
            <Icon name="close" size={16} />
          </button>
        )}
      </div>
      <div className="chips" id="cats" role="group" aria-label={t('machines.categories')}>
        {['All', ...CATEGORIES].map((c) => (
          <button type="button" key={c} className={`chip ${category === c ? 'selected' : ''}`} aria-pressed={category === c} data-category={c} onClick={() => onCategory(c)}>
            {t(`cat.${c as 'All'}`)}
          </button>
        ))}
      </div>
    </div>
  );
}

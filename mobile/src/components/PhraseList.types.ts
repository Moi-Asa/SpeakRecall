import type {StoredPhrase} from '../../../shared/domain/phraseStorage';
import type {KindFilter,PhraseFilter} from '../../../shared/phraseLibrary';
export type PhraseListProps={cards:StoredPhrase[];allCards:StoredPhrase[];enabled:boolean;filter:PhraseFilter;onFilter:(filter:PhraseFilter)=>void;kind?:KindFilter;onKind?:(kind:KindFilter)=>void;onQuery:(query:string)=>void;onOpen:(card:StoredPhrase)=>void;onDelete:(card:StoredPhrase)=>void;onEdit:(card:StoredPhrase)=>void;onPractice:(card:StoredPhrase)=>void;onDetailChange?:(active:boolean)=>void};

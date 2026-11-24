import type {BinaryRating} from '../../../shared/domain/practiceModel';
export type RatingChoicesProps={choice:BinaryRating|null;disabled:boolean;onChoose:(value:BinaryRating)=>void;items:{value:BinaryRating;label:string;description:string}[]};

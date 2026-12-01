"use client";

import {createContext,useContext} from "react";
import {slugs,type Slug} from "./contracts";

export const CollectionProjects=createContext<readonly Slug[]>(slugs);
export function useCollectionProjects(){
 return useContext(CollectionProjects);
}

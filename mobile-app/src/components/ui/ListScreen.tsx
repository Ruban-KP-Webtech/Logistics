// The list page every module shares: search box + filter button, optional
// status chips, pull-to-refresh, infinite scroll, loading / error / empty
// states, and the floating Add button.

import { ChipRow, EmptyState, ErrorState, Fab, ListFooter, LoadingState, SearchBar } from "@/components/ui/kit";
import type { ReactElement, ReactNode } from "react";
import { FlatList, RefreshControl, View } from "react-native";

type ListState<T> = {
  data: T[];
  total: number;
  loading: boolean;
  refreshing: boolean;
  loadingMore?: boolean;
  error: string | null;
  reload: () => void;
  refresh: () => void;
  loadMore?: () => void;
};

export default function ListScreen<T, C extends string | number | null = string | number | null>(props: {
  list: ListState<T>;
  renderItem: (item: T, index: number) => ReactElement;
  keyOf: (item: T, index: number) => string;
  search?: string;
  onSearch?: (v: string) => void;
  searchPlaceholder?: string;
  chips?: { options: { label: string; value: C }[]; value: C; onChange: (v: C) => void };
  onFilterPress?: () => void;
  filterCount?: number;
  onAdd?: () => void;
  emptyTitle?: string;
  emptyHint?: string;
  header?: ReactNode;
  children?: ReactNode;
}) {
  const { list } = props;
  return (
    <View style={{ flex: 1 }}>
      {props.onSearch ? (
        <SearchBar
          value={props.search ?? ""}
          onChangeText={props.onSearch}
          placeholder={props.searchPlaceholder}
          onFilterPress={props.onFilterPress}
          filterCount={props.filterCount}
        />
      ) : null}
      {props.chips ? <ChipRow<C> {...props.chips} /> : <View style={{ height: 4 }} />}
      {props.header}
      {list.loading && !list.refreshing ? (
        <LoadingState />
      ) : list.error && list.data.length === 0 ? (
        <ErrorState message={list.error} onRetry={list.reload} />
      ) : (
        <FlatList
          data={list.data}
          keyExtractor={props.keyOf}
          renderItem={({ item, index }) => props.renderItem(item, index)}
          refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={list.refresh} />}
          onEndReachedThreshold={0.4}
          onEndReached={() => list.loadMore?.()}
          contentContainerStyle={{ paddingBottom: 96 }}
          ListEmptyComponent={<EmptyState title={props.emptyTitle ?? "Nothing found"} hint={props.emptyHint ?? "Try a different search or filter."} />}
          ListFooterComponent={<ListFooter shown={list.data.length} total={list.total} loadingMore={list.loadingMore} />}
        />
      )}
      {props.onAdd ? <Fab onPress={props.onAdd} /> : null}
      {props.children}
    </View>
  );
}

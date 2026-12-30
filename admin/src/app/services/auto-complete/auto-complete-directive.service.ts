import { Directive, ElementRef, HostListener, Input, Renderer2 } from '@angular/core';

@Directive({
  selector: '[appAutocomplete]',
  standalone: true
})
export class AutoCompleteDirective {
  @Input() appAutocompleteList: string[] = [];
  private suggestionsContainer: HTMLDivElement | null = null;
  private selectedSuggestionIndex: number = -1;

  constructor(private el: ElementRef, private renderer: Renderer2) {}

  @HostListener('input', ['$event'])
  onInput(event: any) {
    const inputText = event.target.value.toLowerCase();
    const suggestions = this.appAutocompleteList.filter((item) =>
      item.toLowerCase().includes(inputText)
    );
    this.showSuggestions(suggestions);
    if (inputText.trim() === '') {
      this.clearSuggestions();
      this.hideSuggestionDiv();
    }
  }

  private showSuggestions(suggestions: string[]): void {
    if (!this.suggestionsContainer) {
      this.createSuggestionsContainer();
    }

    this.clearSuggestions();

    suggestions.forEach((suggestion) => {
      const suggestionElement = document.createElement('div');
      suggestionElement.textContent = suggestion;
      suggestionElement.classList.add('suggestion');
      suggestionElement.addEventListener('click', () => this.onSuggestionClick(suggestion));
      this.suggestionsContainer?.appendChild(suggestionElement);
    });

    this.positionSuggestions();
    this.showSuggestionDiv();
  }

  private createSuggestionsContainer(): void {
    this.suggestionsContainer = document.createElement('div');
    this.suggestionsContainer.classList.add('suggestions');
    this.el.nativeElement.parentElement?.appendChild(this.suggestionsContainer);
  }

  private clearSuggestions(): void {
    if (this.suggestionsContainer) {
      while (this.suggestionsContainer.firstChild) {
        this.suggestionsContainer.removeChild(this.suggestionsContainer.firstChild);
      }
    }
  }

  private positionSuggestions(): void {
    if (this.suggestionsContainer) {
      const rect = this.el.nativeElement.getBoundingClientRect();
      // this.suggestionsContainer.style.left = `${rect.left}px`;
      this.suggestionsContainer.style.width = `${rect.width}px`;
    }
  }

  private showSuggestionDiv(): void {
    if (this.suggestionsContainer) {
      this.suggestionsContainer.style.display = 'block';
    }
  }

  private onSuggestionClick(value: string): void {
    this.el.nativeElement.value = value;
    this.el.nativeElement.dispatchEvent(new Event('input'));
    this.clearSuggestions();
    this.hideSuggestionDiv();
  }

  private hideSuggestionDiv(): void {
    if (this.suggestionsContainer) {
      this.suggestionsContainer.style.display = 'none';
    }
  }

  @HostListener('keydown', ['$event'])
  onKeyDown(event: KeyboardEvent) {
    if (this.suggestionsContainer) {
      switch (event.key) {
        case 'ArrowUp':
          event.preventDefault();
          this.navigateSuggestions(-1);
          break;
        case 'ArrowDown':
          event.preventDefault();
          this.navigateSuggestions(1);
          break;
        case 'Enter':
          event.preventDefault();
          this.selectSuggestion();
          break;
        case 'Escape':
          this.clearSuggestions();
          break;
      }
    }
  }

  private navigateSuggestions(direction: number): void {
    const suggestions = this.suggestionsContainer!.querySelectorAll('.suggestion');

    if (suggestions.length > 0) {
      this.selectedSuggestionIndex += direction;

      this.selectedSuggestionIndex = Math.max(0, Math.min(this.selectedSuggestionIndex, suggestions.length - 1));

      suggestions.forEach((suggestion) => {
        suggestion.classList.remove('selected');
      });

      suggestions[this.selectedSuggestionIndex].classList.add('selected');
    }
  }

  private selectSuggestion(): void {
    const suggestions = this.suggestionsContainer!.querySelectorAll('.suggestion');

    if (suggestions.length > 0 && this.selectedSuggestionIndex >= 0) {
      const selectedValue = suggestions[this.selectedSuggestionIndex].textContent;
      this.el.nativeElement.value = selectedValue;
      this.el.nativeElement.dispatchEvent(new Event('input'));
      this.clearSuggestions();
      this.hideSuggestionDiv();
    }
  }
}

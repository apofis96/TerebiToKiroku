using Mediator;
using System.Diagnostics.CodeAnalysis;
using TerebiToKiroku.Application.Interfaces;
using TerebiToKiroku.Domain.Abstractions;

namespace TerebiToKiroku.Application.Videos.GetVideoInfo
{
    public sealed record GetVideoInfoQuery : IQuery<GetVideoInfoResponse>, IValidate
    {
        public required string Key { get; set; }

        public bool IsValid([NotNullWhen(false)] out ValidationError? error)
        
        {
            var validator = new GetVideoInfoQueryValidator();
            var result = validator.Validate(this);
            error = result.IsValid ? null : new ValidationError([.. result.Errors.Select(e => e.ErrorMessage)]);
   
            return result.IsValid;
        }
    }
}
